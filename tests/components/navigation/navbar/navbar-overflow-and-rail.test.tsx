import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import { Button } from "@/components/ui/button"
import { ResponsiveProvider } from "@/components/ui/shadcn-extended/responsive-provider"
import { NavbarDemo } from "../../../../registry/shadcn/examples/navigation/navbar-demo"
import { NavbarPlayground } from "../../../../apps/docs/src/playgrounds/navbar-playground"
import {
  Navbar,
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
  type BarDensity,
  type BarRailMode,
} from "@/components/ui/shadcn-extended/navbar"
import { runAxe } from "../../../setup/axe"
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
    expect(getComputedStyle(navEl).overflowX).toBe("hidden")
    expect(getComputedStyle(navEl).overflowY).toBe("hidden")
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

  it("stacks NavbarLink and NavbarSeparator vertically inside vertical rail NavbarItem without crushing labels or overflowing", async () => {
    await emulateFineDesktop(1280, 800)

    function RailSeparatorHarness({
      railMode,
    }: {
      readonly railMode: BarRailMode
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
            <Navbar data-testid="sep-rail-navbar" aria-label="Workspace rail">
              <NavbarContent data-testid="sep-rail-content">
                <NavbarBrand>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    className="size-4 shrink-0"
                  />
                  <NavbarLabel>Workspace</NavbarLabel>
                </NavbarBrand>
                <NavbarNav>
                  <NavbarList data-testid="sep-rail-list">
                    {OVERFLOW_LINKS.slice(0, 4).map((item, idx) => (
                      <NavbarItem
                        key={item.id}
                        data-testid={`sep-rail-item-${item.id}`}
                      >
                        <NavbarLink
                          data-testid={`sep-rail-link-${item.id}`}
                          href={`#${item.id}`}
                          active={idx === 0}
                          onClick={(event) => event.preventDefault()}
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 16 16"
                            className="size-4 shrink-0"
                          />
                          <NavbarLabel
                            data-testid={`sep-rail-label-${item.id}`}
                          >
                            {item.label}
                          </NavbarLabel>
                        </NavbarLink>
                        {idx === 2 ? (
                          <NavbarSeparator data-testid="sep-rail-divider" />
                        ) : null}
                      </NavbarItem>
                    ))}
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main className="p-6">
                <h1>Vertical rail separator harness</h1>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      )
    }

    const { rerender, unmount } = await render(
      <RailSeparatorHarness railMode="expanded" />,
    )
    await nextFrames(3)

    const navbarEl = page
      .getByTestId("sep-rail-navbar")
      .element() as HTMLElement
    const listEl = page.getByTestId("sep-rail-list").element() as HTMLElement
    const dividerEl = page
      .getByTestId("sep-rail-divider")
      .element() as HTMLElement
    const pairedLinkEl = page
      .getByTestId("sep-rail-link-components")
      .element() as HTMLElement
    const pairedLabelEl = page
      .getByTestId("sep-rail-label-components")
      .element() as HTMLElement

    // Expanded 240px rail: destination label stays readable (> 0px) and separator stacks below link with zero overflow
    expect(Math.round(navbarEl.getBoundingClientRect().width)).toBe(240)
    expect(pairedLabelEl.getBoundingClientRect().width).toBeGreaterThan(40)
    expect(dividerEl.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      pairedLinkEl.getBoundingClientRect().bottom - 1,
    )
    expect(listEl.scrollWidth).toBeLessThanOrEqual(listEl.clientWidth + 1)
    expect(navbarEl.scrollWidth).toBeLessThanOrEqual(navbarEl.clientWidth + 1)

    const axeExpanded = await runAxe(document.body)
    expect(axeExpanded.violations).toEqual([])

    // Collapsed and icon modes center links horizontally while stacking the horizontal separator below
    for (const compactMode of ["collapsed", "icon"] as const) {
      await rerender(<RailSeparatorHarness railMode={compactMode} />)
      await nextFrames(3)

      const itemRect = page
        .getByTestId("sep-rail-item-components")
        .element()
        .getBoundingClientRect()
      const linkRect = pairedLinkEl.getBoundingClientRect()
      const sepRect = dividerEl.getBoundingClientRect()

      const itemCenterX = itemRect.left + itemRect.width / 2
      const linkCenterX = linkRect.left + linkRect.width / 2
      expect(Math.abs(linkCenterX - itemCenterX)).toBeLessThanOrEqual(2)
      expect(sepRect.top).toBeGreaterThanOrEqual(linkRect.bottom - 1)
      expect(listEl.scrollWidth).toBeLessThanOrEqual(listEl.clientWidth + 1)
    }

    await unmount()
  })

  it("contains 390px mobile bottom floating-pill links, badges, and actions without overlap and clips custom NavbarIndicator on horizontal scroll", async () => {
    await page.viewport(390, 844)
    await nextFrames(2)

    const { unmount } = await render(
      <NavbarProvider
        edge="bottom"
        preset="floating-pill"
        landmark="navigation"
        safeArea={false}
      >
        <NavbarLayout>
          <Navbar data-testid="pill390-navbar" aria-label="Mobile bottom pill">
            <NavbarContent data-testid="pill390-content">
              <NavbarBrand data-testid="pill390-brand">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  className="size-4 shrink-0"
                />
                <NavbarLabel>Acme</NavbarLabel>
              </NavbarBrand>
              <NavbarNav data-testid="pill390-nav">
                <NavbarList data-testid="pill390-list">
                  <NavbarItem>
                    <NavbarLink
                      data-testid="pill390-link-0"
                      href="#home"
                      active
                      onClick={(event) => event.preventDefault()}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        className="size-4 shrink-0"
                      />
                      <NavbarLabel>Home</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                  <NavbarItem>
                    <NavbarLink
                      data-testid="pill390-link-1"
                      href="#explore"
                      onClick={(event) => event.preventDefault()}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        className="size-4 shrink-0"
                      />
                      <NavbarLabel>Explore</NavbarLabel>
                    </NavbarLink>
                  </NavbarItem>
                  <NavbarItem>
                    <NavbarLink
                      data-testid="pill390-link-2"
                      href="#projects"
                      onClick={(event) => event.preventDefault()}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        className="size-4 shrink-0"
                      />
                      <NavbarLabel>Projects</NavbarLabel>
                      <NavbarBadge
                        data-testid="pill390-badge-dot"
                        dot
                        srLabel="Updated projects"
                      />
                    </NavbarLink>
                  </NavbarItem>
                  <NavbarItem>
                    <NavbarLink
                      data-testid="pill390-link-3"
                      href="#inbox"
                      onClick={(event) => event.preventDefault()}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 16 16"
                        className="size-4 shrink-0"
                      />
                      <NavbarLabel>Inbox</NavbarLabel>
                      <NavbarBadge
                        data-testid="pill390-badge-count"
                        count={12}
                        srLabel="12 unread messages"
                      />
                    </NavbarLink>
                  </NavbarItem>
                </NavbarList>
              </NavbarNav>
              <NavbarActions data-testid="pill390-actions">
                <NavbarSeparator />
                <Button
                  type="button"
                  size="icon-sm"
                  data-testid="pill390-action-btn"
                  aria-label="New item"
                >
                  +
                </Button>
              </NavbarActions>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main className="p-4">
              <h1>390px Bottom Pill</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )
    await nextFrames(3)

    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    )

    const contentEl = page
      .getByTestId("pill390-content")
      .element() as HTMLElement
    const brandEl = page.getByTestId("pill390-brand").element() as HTMLElement
    const navEl = page.getByTestId("pill390-nav").element() as HTMLElement
    const actionsEl = page
      .getByTestId("pill390-actions")
      .element() as HTMLElement
    const actionBtn = page
      .getByTestId("pill390-action-btn")
      .element() as HTMLElement

    const navStyle = getComputedStyle(navEl)
    expect(navStyle.overflowX).toBe("hidden")
    expect(navStyle.overflowY).toBe("hidden")

    const contentRect = contentEl.getBoundingClientRect()
    const brandRect = brandEl.getBoundingClientRect()
    const navRect = navEl.getBoundingClientRect()
    const actionsRect = actionsEl.getBoundingClientRect()

    // Slots share pill width cleanly without collision
    expect(brandRect.right).toBeLessThanOrEqual(navRect.left + 1)
    expect(navRect.right).toBeLessThanOrEqual(actionsRect.left + 1)
    expect(actionsRect.right).toBeLessThanOrEqual(contentRect.right + 1)

    // Links and badges stay within NavbarNav & pill bounds without overlapping each other or NavbarActions
    const links = [0, 1, 2, 3].map(
      (idx) => page.getByTestId(`pill390-link-${idx}`).element() as HTMLElement,
    )
    for (let i = 0; i < links.length; i += 1) {
      const linkRect = links[i]!.getBoundingClientRect()
      expect(linkRect.left).toBeGreaterThanOrEqual(navRect.left - 1)
      expect(linkRect.right).toBeLessThanOrEqual(navRect.right + 1)
      expect(linkRect.right).toBeLessThanOrEqual(actionsRect.left + 1)
      if (i > 0) {
        const prevRect = links[i - 1]!.getBoundingClientRect()
        expect(prevRect.right).toBeLessThanOrEqual(linkRect.left + 1)
      }
    }

    for (const badgeId of ["pill390-badge-dot", "pill390-badge-count"]) {
      const badgeRect = page
        .getByTestId(badgeId)
        .element()
        .getBoundingClientRect()
      expect(badgeRect.left).toBeGreaterThanOrEqual(contentRect.left - 1)
      expect(badgeRect.right).toBeLessThanOrEqual(contentRect.right + 1)
      expect(badgeRect.right).toBeLessThanOrEqual(actionsRect.left + 1)
    }

    const actionRect = actionBtn.getBoundingClientRect()
    const hitAtAction = document.elementFromPoint(
      actionRect.left + actionRect.width / 2,
      actionRect.top + actionRect.height / 2,
    )
    expect(actionsEl.contains(hitAtAction)).toBe(true)

    const pillAxe = await runAxe(document.body)
    expect(pillAxe.violations).toEqual([])

    await unmount()
  })

  it("mounts custom NavbarIndicator with a single NavIndicatorController without rebuilding observers or doubling layout reads", async () => {
    await emulateFineDesktop(1280, 800)

    const OriginalResizeObserver = window.ResizeObserver
    let resizeObserverConstructs = 0
    let resizeObserverDisconnects = 0
    let activeLinkRectReads = 0

    const origGetBoundingClientRect = Element.prototype.getBoundingClientRect
    const rectSpy = vi
      .spyOn(Element.prototype, "getBoundingClientRect")
      .mockImplementation(function (this: Element) {
        if (this.getAttribute("data-testid") === "single-ctrl-link-0") {
          activeLinkRectReads += 1
        }
        return origGetBoundingClientRect.call(this)
      })

    class CountingResizeObserver extends OriginalResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        super(callback)
        resizeObserverConstructs += 1
      }
      override disconnect(): void {
        resizeObserverDisconnects += 1
        super.disconnect()
      }
    }

    window.ResizeObserver = CountingResizeObserver

    try {
      function SingleControllerHarness({
        showCustomIndicator,
      }: {
        readonly showCustomIndicator: boolean
      }) {
        return (
          <NavbarProvider
            edge="top"
            preset="solid"
            landmark="navigation"
            safeArea={false}
          >
            <Navbar aria-label="Single controller nav">
              <NavbarContent>
                <NavbarNav
                  data-testid="single-ctrl-nav"
                  indicatorActivePolicy="rest"
                >
                  {showCustomIndicator ? (
                    <NavbarIndicator data-testid="single-ctrl-indicator" />
                  ) : null}
                  <NavbarList data-testid="single-ctrl-list">
                    <NavbarItem>
                      <NavbarLink
                        data-testid="single-ctrl-link-0"
                        href="#one"
                        active
                        onClick={(event) => event.preventDefault()}
                      >
                        <NavbarLabel>Overview</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                    <NavbarItem>
                      <NavbarLink
                        href="#two"
                        onClick={(event) => event.preventDefault()}
                      >
                        <NavbarLabel>Billing</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
          </NavbarProvider>
        )
      }

      // Measure baseline mount geometry reads without custom NavbarIndicator
      const { unmount: unmountBaseline } = await render(
        <SingleControllerHarness showCustomIndicator={false} />,
      )
      const baselineMountRectReads = activeLinkRectReads
      await unmountBaseline()

      resizeObserverConstructs = 0
      resizeObserverDisconnects = 0
      activeLinkRectReads = 0

      const { rerender, unmount } = await render(
        <SingleControllerHarness showCustomIndicator={true} />,
      )
      const customMountRectReads = activeLinkRectReads
      await nextFrames(3)

      const navEl = page.getByTestId("single-ctrl-nav").element() as HTMLElement
      const listEl = page
        .getByTestId("single-ctrl-list")
        .element() as HTMLElement
      const indicatorEl = page
        .getByTestId("single-ctrl-indicator")
        .element() as HTMLElement

      // Single controller constructed on mount with zero teardown/rebuilds and zero extra geometry reads vs default ::before mode
      expect(resizeObserverConstructs).toBe(1)
      expect(resizeObserverDisconnects).toBe(0)
      expect(customMountRectReads).toBeGreaterThan(0)
      expect(customMountRectReads).toBeLessThanOrEqual(baselineMountRectReads)
      expect(navEl.hasAttribute("data-indicator-visible")).toBe(true)
      expect(listEl.hasAttribute("data-indicator-visible")).toBe(false)
      expect(indicatorEl.hasAttribute("data-visible")).toBe(true)

      // Toggling custom NavbarIndicator off and back on retargets the same controller in place
      await rerender(<SingleControllerHarness showCustomIndicator={false} />)
      await nextFrames(2)
      expect(resizeObserverConstructs).toBe(1)
      expect(resizeObserverDisconnects).toBe(0)
      expect(listEl.hasAttribute("data-indicator-visible")).toBe(true)
      expect(navEl.hasAttribute("data-indicator-visible")).toBe(false)

      await rerender(<SingleControllerHarness showCustomIndicator={true} />)
      await nextFrames(2)
      expect(resizeObserverConstructs).toBe(1)
      expect(resizeObserverDisconnects).toBe(0)
      expect(navEl.hasAttribute("data-indicator-visible")).toBe(true)
      expect(listEl.hasAttribute("data-indicator-visible")).toBe(false)

      await unmount()
      expect(resizeObserverDisconnects).toBe(1)
    } finally {
      rectSpy.mockRestore()
      window.ResizeObserver = OriginalResizeObserver
    }
  })
})
