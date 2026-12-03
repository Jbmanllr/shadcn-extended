import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  ResponsiveHeader,
  ResponsiveHeaderBar,
  ResponsiveHeaderBrand,
  ResponsiveHeaderInset,
  ResponsiveHeaderProvider,
} from "@/components/ui/responsive-header"
import {
  ResponsiveNavigationMenu,
  ResponsiveNavigationMenuContent,
  ResponsiveNavigationMenuDrilldown,
  ResponsiveNavigationMenuItem,
  ResponsiveNavigationMenuLink,
  ResponsiveNavigationMenuList,
  ResponsiveNavigationMenuMobileTrigger,
  ResponsiveNavigationMenuPositioner,
  ResponsiveNavigationMenuTrigger,
} from "@/components/ui/responsive-navigation-menu"
import {
  type NavIndicatorActivePolicy,
  type NavIndicatorState,
} from "@/hooks/use-nav-indicator"
import {
  BarRetractionLockContext,
  createBarRetractionLockController,
  type BarPopupSide,
} from "@/lib/bar-retraction-lock-context"
import { runAxe } from "../../setup/axe"
import { nextFrames, parsePx } from "../../setup/browser-helpers"

const THREE_WAY = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

function getMountedPositioners(): HTMLElement[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>("div[data-side][data-align]"),
  )
}

async function waitForSettled(element: HTMLElement): Promise<void> {
  await expect
    .poll(() => {
      const style = getComputedStyle(element)
      return (
        parseFloat(style.opacity) === 1 &&
        (style.transform === "none" ||
          style.transform === "matrix(1, 0, 0, 1, 0, 0)")
      )
    })
    .toBe(true)
}

afterEach(async () => {
  vi.restoreAllMocks()
  window.scrollTo(0, 0)
  await page.viewport(1024, 768)
})

describe("ResponsiveNavigationMenu header integration & Nav Indicator in Chromium", () => {
  it("preserves standalone behavior unchanged outside BarRetractionLockContext with absolute Positioner, zero indicator overhead, and zero axe violations", async () => {
    await page.viewport(1024, 768)

    await render(
      <main className="p-6">
        <ResponsiveNavigationMenu responsive={THREE_WAY}>
          <ResponsiveNavigationMenuList data-testid="standalone-list">
            <ResponsiveNavigationMenuItem value="products">
              <ResponsiveNavigationMenuTrigger>
                Products
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <div className="w-56 p-2">
                  <ResponsiveNavigationMenuLink
                    href="#analytics"
                    onClick={(event) => event.preventDefault()}
                  >
                    Analytics
                  </ResponsiveNavigationMenuLink>
                </div>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
            <ResponsiveNavigationMenuItem>
              <ResponsiveNavigationMenuLink
                href="#pricing"
                active
                onClick={(event) => event.preventDefault()}
              >
                Pricing
              </ResponsiveNavigationMenuLink>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
      </main>,
    )

    const list = page.getByTestId("standalone-list").element() as HTMLElement
    const productsTrigger = page.getByRole("button", { name: "Products" })
    await productsTrigger.click()

    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()

    const positioners = getMountedPositioners()
    expect(positioners).toHaveLength(1)
    expect(getComputedStyle(positioners[0]).position).toBe("absolute")

    expect(list.hasAttribute("data-indicator-visible")).toBe(false)
    expect(list.hasAttribute("data-indicator-instant")).toBe(false)
    expect(list.style.getPropertyValue("--nav-indicator-w")).toBe("")

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])
  })

  it("acquires portal-safe and hover-safe Retraction Lock inside BarRetractionLockContext while keeping sibling menus inside <main> isolated", async () => {
    await page.viewport(1024, 768)

    const controller = createBarRetractionLockController({
      positionMethod: "fixed",
    })
    const lockTransitions: boolean[] = []
    const unsubscribe = controller.subscribe(() => {
      lockTransitions.push(controller.isLocked())
    })

    try {
      await render(
        <div>
          <header
            data-testid="site-header"
            className="border-b border-border bg-background p-4"
          >
            <BarRetractionLockContext value={controller}>
              <ResponsiveNavigationMenu
                aria-label="Header navigation"
                responsive={THREE_WAY}
              >
                <ResponsiveNavigationMenuList>
                  <ResponsiveNavigationMenuItem value="products">
                    <ResponsiveNavigationMenuTrigger>
                      Products
                    </ResponsiveNavigationMenuTrigger>
                    <ResponsiveNavigationMenuContent>
                      <div className="w-56 p-2">
                        <ResponsiveNavigationMenuLink
                          href="#analytics"
                          onClick={(event) => event.preventDefault()}
                        >
                          Analytics
                        </ResponsiveNavigationMenuLink>
                      </div>
                    </ResponsiveNavigationMenuContent>
                  </ResponsiveNavigationMenuItem>
                  <ResponsiveNavigationMenuItem>
                    <ResponsiveNavigationMenuLink
                      href="#pricing"
                      onClick={(event) => event.preventDefault()}
                    >
                      Pricing
                    </ResponsiveNavigationMenuLink>
                  </ResponsiveNavigationMenuItem>
                </ResponsiveNavigationMenuList>
              </ResponsiveNavigationMenu>
            </BarRetractionLockContext>
          </header>
          <main className="p-6">
            <div className="mb-48 flex justify-end">
              <button type="button" data-testid="neutral-outside">
                Outside
              </button>
            </div>
            <ResponsiveNavigationMenu
              aria-label="In-page navigation"
              responsive={THREE_WAY}
            >
              <ResponsiveNavigationMenuList>
                <ResponsiveNavigationMenuItem value="resources">
                  <ResponsiveNavigationMenuTrigger>
                    Resources
                  </ResponsiveNavigationMenuTrigger>
                  <ResponsiveNavigationMenuContent>
                    <div className="w-56 p-2">
                      <ResponsiveNavigationMenuLink
                        href="#guides"
                        onClick={(event) => event.preventDefault()}
                      >
                        Guides
                      </ResponsiveNavigationMenuLink>
                    </div>
                  </ResponsiveNavigationMenuContent>
                </ResponsiveNavigationMenuItem>
              </ResponsiveNavigationMenuList>
            </ResponsiveNavigationMenu>
          </main>
        </div>,
      )

      expect(controller.isLocked()).toBe(false)

      // Opening a secondary menu inside <main> must NEVER lock the header
      await page.getByRole("button", { name: "Resources" }).click()
      await expect
        .element(page.getByRole("link", { name: "Guides" }))
        .toBeVisible()
      expect(controller.isLocked()).toBe(false)
      expect(lockTransitions).toEqual([])

      await userEvent.keyboard("{Escape}")
      await expect
        .element(page.getByRole("link", { name: "Guides" }))
        .not.toBeInTheDocument()

      // Hover-opening the header menu acquires Retraction Lock without keyboard focus
      const headerEl = page.getByTestId("site-header").element() as HTMLElement
      await userEvent.hover(page.getByRole("button", { name: "Products" }))
      const analyticsLink = page.getByRole("link", { name: "Analytics" })
      await expect.element(analyticsLink).toBeVisible()
      await expect.poll(() => controller.isLocked()).toBe(true)

      // Moving keyboard focus into portaled NavigationMenuContent (outside <header>) keeps lock held
      const analyticsEl = analyticsLink.element() as HTMLElement
      analyticsEl.focus()
      expect(document.activeElement).toBe(analyticsEl)
      expect(headerEl.contains(document.activeElement)).toBe(false)
      expect(controller.isLocked()).toBe(true)

      // Dismissing popup releases Retraction Lock
      await userEvent.keyboard("{Escape}")
      await expect.element(analyticsLink).not.toBeInTheDocument()
      await userEvent.hover(page.getByTestId("neutral-outside"))
      await expect.poll(() => controller.isLocked()).toBe(false)
      expect(lockTransitions).toEqual([true, false])
    } finally {
      unsubscribe()
    }
  })

  it("holds Retraction Lock continuously across Drawer, Sheet, Accordion & Drilldown, live Surface swaps, widen reset, and unmount", async () => {
    for (const presentation of ["accordion", "drilldown"] as const) {
      await page.viewport(375, 812)

      const Root =
        presentation === "drilldown"
          ? ResponsiveNavigationMenuDrilldown
          : ResponsiveNavigationMenu
      const controller = createBarRetractionLockController({
        positionMethod: "fixed",
      })
      let transientUnlocks = 0
      const unsubscribe = controller.subscribe(() => {
        if (!controller.isLocked()) {
          transientUnlocks += 1
        }
      })

      const view = await render(
        <div>
          <header className="border-b border-border bg-background p-4">
            <BarRetractionLockContext value={controller}>
              <Root responsive={THREE_WAY}>
                <ResponsiveNavigationMenuMobileTrigger
                  render={<Button variant="outline" />}
                >
                  Open Nav
                </ResponsiveNavigationMenuMobileTrigger>
                <ResponsiveNavigationMenuList>
                  <ResponsiveNavigationMenuItem value="products">
                    <ResponsiveNavigationMenuTrigger>
                      Products
                    </ResponsiveNavigationMenuTrigger>
                    <ResponsiveNavigationMenuContent>
                      <ResponsiveNavigationMenuLink
                        href="#analytics"
                        onClick={(event) => event.preventDefault()}
                      >
                        Analytics
                      </ResponsiveNavigationMenuLink>
                    </ResponsiveNavigationMenuContent>
                  </ResponsiveNavigationMenuItem>
                </ResponsiveNavigationMenuList>
              </Root>
            </BarRetractionLockContext>
          </header>
          <main className="p-4">Content</main>
        </div>,
      )

      try {
        expect(controller.isLocked()).toBe(false)

        // Open Drawer at 375px -> lock acquired
        const mobileTrigger = page.getByRole("button", { name: "Open Nav" })
        await mobileTrigger.click()
        await expect
          .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
          .not.toBeNull()
        await expect.poll(() => controller.isLocked()).toBe(true)

        // Expand section (Accordion) or drill into nested Drawer (Drilldown) -> lock held
        await page.getByRole("button", { name: "Products" }).click()
        await expect
          .element(page.getByRole("link", { name: "Analytics" }))
          .toBeVisible()
        expect(controller.isLocked()).toBe(true)

        // Live swap Drawer (375px) -> Sheet (640px) while open: zero transient unlock
        transientUnlocks = 0
        await page.viewport(640, 812)
        await expect
          .poll(() => document.querySelector('[data-slot="sheet-content"]'))
          .not.toBeNull()
        expect(controller.isLocked()).toBe(true)
        expect(transientUnlocks).toBe(0)

        // Close Sheet via Escape (for Drilldown, also verify drilling into a Sheet sub-panel and popping it keeps lock held)
        if (presentation === "drilldown") {
          await page.getByRole("button", { name: "Products" }).click()
          await expect
            .poll(() =>
              document.querySelector(
                '[data-slot="responsive-navigation-menu-drilldown-panel"]',
              ),
            )
            .not.toBeNull()
          expect(controller.isLocked()).toBe(true)

          await userEvent.keyboard("{Escape}")
          await expect
            .poll(() =>
              document.querySelector(
                '[data-slot="responsive-navigation-menu-drilldown-panel"]',
              ),
            )
            .toBeNull()
          expect(controller.isLocked()).toBe(true)
        }
        await userEvent.keyboard("{Escape}")
        await expect
          .poll(() => document.querySelector('[data-slot="sheet-content"]'))
          .toBeNull()
        await expect.poll(() => controller.isLocked()).toBe(false)

        // Open Sheet then widen to "navigation-menu" (1024px): uncontrolled open resets -> lock released
        await mobileTrigger.click()
        await expect
          .poll(() => document.querySelector('[data-slot="sheet-content"]'))
          .not.toBeNull()
        await expect.poll(() => controller.isLocked()).toBe(true)

        await page.viewport(1024, 768)
        await expect
          .poll(() => document.querySelector('[data-slot="navigation-menu"]'))
          .not.toBeNull()
        await expect.poll(() => controller.isLocked()).toBe(false)

        // Narrow back to Drawer, open, then unmount -> cleanup releases lock
        await page.viewport(375, 812)
        await expect.element(mobileTrigger).toBeVisible()
        await mobileTrigger.click()
        await expect
          .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
          .not.toBeNull()
        await expect.poll(() => controller.isLocked()).toBe(true)
      } finally {
        await view.unmount()
        unsubscribe()
      }

      expect(controller.isLocked()).toBe(false)
    }
  })

  it("uses positionMethod='fixed' for scroll stability inside non-static headers without double-mounting, respects explicit overrides, and preserves static header delegation", async () => {
    await page.viewport(1024, 768)

    // 1. Fixed header WITHOUT custom positioner -> auto-mounts single fixed positioner with zero scroll drift
    const fixedController = createBarRetractionLockController({
      positionMethod: "fixed",
    })
    const autoFixedView = await render(
      <div>
        <header className="sticky top-0 z-40 border-b border-border bg-background p-3">
          <BarRetractionLockContext value={fixedController}>
            <ResponsiveNavigationMenu responsive={THREE_WAY}>
              <ResponsiveNavigationMenuList>
                <ResponsiveNavigationMenuItem value="products">
                  <ResponsiveNavigationMenuTrigger>
                    Products
                  </ResponsiveNavigationMenuTrigger>
                  <ResponsiveNavigationMenuContent>
                    <div className="w-56 p-2">
                      <ResponsiveNavigationMenuLink
                        href="#analytics"
                        onClick={(event) => event.preventDefault()}
                      >
                        Analytics
                      </ResponsiveNavigationMenuLink>
                    </div>
                  </ResponsiveNavigationMenuContent>
                </ResponsiveNavigationMenuItem>
              </ResponsiveNavigationMenuList>
            </ResponsiveNavigationMenu>
          </BarRetractionLockContext>
        </header>
        <main className="h-[2400px] p-6">Tall page content</main>
      </div>,
    )

    const trigger = page.getByRole("button", { name: "Products" })
    await trigger.click()
    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()
    await nextFrames(2)

    const autoPositioners = getMountedPositioners()
    expect(autoPositioners).toHaveLength(1)
    expect(getComputedStyle(autoPositioners[0]).position).toBe("fixed")

    const triggerEl = trigger.element() as HTMLElement
    const initialGap =
      autoPositioners[0].getBoundingClientRect().top -
      triggerEl.getBoundingClientRect().bottom

    window.scrollTo(0, 600)
    await nextFrames(4)

    expect(window.scrollY).toBeGreaterThan(500)
    const afterScrollGap =
      autoPositioners[0].getBoundingClientRect().top -
      triggerEl.getBoundingClientRect().bottom
    expect(Math.abs(afterScrollGap - initialGap)).toBeLessThanOrEqual(2)

    await autoFixedView.unmount()
    window.scrollTo(0, 0)
    await expect.poll(() => getMountedPositioners().length).toBe(0)

    // 2. Fixed header WITH explicit <ResponsiveNavigationMenuPositioner /> (omitted positionMethod) -> inherits "fixed", never double-mounted
    const customInheritedView = await render(
      <header className="p-3">
        <BarRetractionLockContext value={fixedController}>
          <ResponsiveNavigationMenu responsive={THREE_WAY}>
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem value="products">
                <ResponsiveNavigationMenuTrigger>
                  Products
                </ResponsiveNavigationMenuTrigger>
                <ResponsiveNavigationMenuContent>
                  <div className="w-56 p-2">
                    <ResponsiveNavigationMenuLink
                      href="#analytics"
                      onClick={(event) => event.preventDefault()}
                    >
                      Analytics
                    </ResponsiveNavigationMenuLink>
                  </div>
                </ResponsiveNavigationMenuContent>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuPositioner />
          </ResponsiveNavigationMenu>
        </BarRetractionLockContext>
      </header>,
    )

    await page.getByRole("button", { name: "Products" }).click()
    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()
    const inheritedPositioners = getMountedPositioners()
    expect(inheritedPositioners).toHaveLength(1)
    expect(getComputedStyle(inheritedPositioners[0]).position).toBe("fixed")
    await customInheritedView.unmount()
    await expect.poll(() => getMountedPositioners().length).toBe(0)

    // 3. Fixed header WITH explicit <ResponsiveNavigationMenuPositioner positionMethod="absolute" /> -> explicit override preserved, single positioner
    const customOverrideView = await render(
      <header className="p-3">
        <BarRetractionLockContext value={fixedController}>
          <ResponsiveNavigationMenu responsive={THREE_WAY}>
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem value="products">
                <ResponsiveNavigationMenuTrigger>
                  Products
                </ResponsiveNavigationMenuTrigger>
                <ResponsiveNavigationMenuContent>
                  <div className="w-56 p-2">
                    <ResponsiveNavigationMenuLink
                      href="#analytics"
                      onClick={(event) => event.preventDefault()}
                    >
                      Analytics
                    </ResponsiveNavigationMenuLink>
                  </div>
                </ResponsiveNavigationMenuContent>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuPositioner positionMethod="absolute" />
          </ResponsiveNavigationMenu>
        </BarRetractionLockContext>
      </header>,
    )

    await page.getByRole("button", { name: "Products" }).click()
    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()
    const overridePositioners = getMountedPositioners()
    expect(overridePositioners).toHaveLength(1)
    expect(getComputedStyle(overridePositioners[0]).position).toBe("absolute")
    await customOverrideView.unmount()
    await expect.poll(() => getMountedPositioners().length).toBe(0)

    // 4. Static header (positionMethod="absolute") without custom positioner -> preserves stock absolute delegation
    const staticController = createBarRetractionLockController({
      positionMethod: "absolute",
    })
    const staticView = await render(
      <header className="p-3">
        <BarRetractionLockContext value={staticController}>
          <ResponsiveNavigationMenu responsive={THREE_WAY}>
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem value="products">
                <ResponsiveNavigationMenuTrigger>
                  Products
                </ResponsiveNavigationMenuTrigger>
                <ResponsiveNavigationMenuContent>
                  <div className="w-56 p-2">
                    <ResponsiveNavigationMenuLink
                      href="#analytics"
                      onClick={(event) => event.preventDefault()}
                    >
                      Analytics
                    </ResponsiveNavigationMenuLink>
                  </div>
                </ResponsiveNavigationMenuContent>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenu>
        </BarRetractionLockContext>
      </header>,
    )

    await page.getByRole("button", { name: "Products" }).click()
    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()
    const staticPositioners = getMountedPositioners()
    expect(staticPositioners).toHaveLength(1)
    expect(getComputedStyle(staticPositioners[0]).position).toBe("absolute")
    await staticView.unmount()
  })

  it("activates opt-in Nav Indicator strictly on top-level Native Surface with zero nested/Drawer/Sheet overhead and zero axe violations", async () => {
    await page.viewport(1024, 768)

    const topEvents: NavIndicatorState[] = []
    const nestedEvents: NavIndicatorState[] = []
    const controller = createBarRetractionLockController({
      positionMethod: "fixed",
    })

    function IndicatorDemo() {
      const [policy, setPolicy] = useState<NavIndicatorActivePolicy>("separate")

      return (
        <div>
          <header className="border-b border-border bg-background p-4">
            <div className="flex items-center gap-4">
              <button
                type="button"
                data-testid="policy-rest"
                onClick={() => setPolicy("rest")}
              >
                Rest Policy
              </button>
              <button type="button" data-testid="before-nav">
                Before Nav
              </button>
              <BarRetractionLockContext value={controller}>
                <ResponsiveNavigationMenu responsive={THREE_WAY}>
                  <ResponsiveNavigationMenuMobileTrigger
                    render={<Button variant="outline" />}
                  >
                    Open Nav
                  </ResponsiveNavigationMenuMobileTrigger>
                  <ResponsiveNavigationMenuList
                    data-testid="top-list"
                    indicator
                    indicatorActivePolicy={policy}
                    onIndicatorChange={(state) => {
                      topEvents.push(state)
                    }}
                  >
                    <ResponsiveNavigationMenuItem value="products">
                      <ResponsiveNavigationMenuTrigger>
                        Products
                      </ResponsiveNavigationMenuTrigger>
                      <ResponsiveNavigationMenuContent>
                        <div className="flex w-64 flex-col gap-2 p-2">
                          <ResponsiveNavigationMenuLink
                            href="#analytics"
                            onClick={(event) => event.preventDefault()}
                          >
                            Analytics
                          </ResponsiveNavigationMenuLink>
                          <ResponsiveNavigationMenu aria-label="Nested tools">
                            <ResponsiveNavigationMenuList
                              data-testid="nested-list"
                              indicator
                              indicatorActivePolicy="rest"
                              onIndicatorChange={(state) => {
                                nestedEvents.push(state)
                              }}
                            >
                              <ResponsiveNavigationMenuItem>
                                <ResponsiveNavigationMenuLink
                                  href="#sdk"
                                  active
                                  onClick={(event) => event.preventDefault()}
                                >
                                  SDK Docs
                                </ResponsiveNavigationMenuLink>
                              </ResponsiveNavigationMenuItem>
                            </ResponsiveNavigationMenuList>
                          </ResponsiveNavigationMenu>
                        </div>
                      </ResponsiveNavigationMenuContent>
                    </ResponsiveNavigationMenuItem>
                    <ResponsiveNavigationMenuItem>
                      <ResponsiveNavigationMenuLink
                        href="#pricing"
                        active
                        onClick={(event) => event.preventDefault()}
                      >
                        Pricing
                      </ResponsiveNavigationMenuLink>
                    </ResponsiveNavigationMenuItem>
                  </ResponsiveNavigationMenuList>
                </ResponsiveNavigationMenu>
              </BarRetractionLockContext>
            </div>
          </header>
          <main className="p-6">Page Body</main>
        </div>
      )
    }

    await render(<IndicatorDemo />)

    const topList = page.getByTestId("top-list").element() as HTMLElement
    const productsTrigger = page.getByRole("button", { name: "Products" })
    const pricingLink = page.getByRole("link", { name: "Pricing" })
    const beforeNavBtn = page.getByTestId("before-nav").element() as HTMLElement

    // Zero extra DOM nodes inside <ul> (strict HTML5 / axe-core list validity)
    expect(topList.tagName).toBe("UL")
    expect(topList.children).toHaveLength(2)
    expect(
      Array.from(topList.children).every((el) => el.tagName === "LI"),
    ).toBe(true)

    // Default indicatorActivePolicy="separate": starts idle
    expect(topList.hasAttribute("data-indicator-visible")).toBe(false)

    // Hover Pricing -> pointer indicator appears with exact width
    await userEvent.hover(pricingLink)
    await expect
      .poll(() => topList.hasAttribute("data-indicator-visible"))
      .toBe(true)
    expect(topEvents.at(-1)?.reason).toBe("pointer")
    const pricingWidth = (
      pricingLink.element() as HTMLElement
    ).getBoundingClientRect().width
    expect(
      parsePx(topList.style.getPropertyValue("--nav-indicator-w")),
    ).toBeCloseTo(pricingWidth, 0)

    // Hover Products -> popup opens; moving pointer into portaled Content keeps indicator anchored to open trigger
    await userEvent.hover(productsTrigger)
    const analyticsLink = page.getByRole("link", { name: "Analytics" })
    await expect.element(analyticsLink).toBeVisible()
    await userEvent.hover(analyticsLink)

    await expect.poll(() => topEvents.at(-1)?.reason).toBe("popup")
    expect(topList.hasAttribute("data-indicator-visible")).toBe(true)
    const productsRect = (
      productsTrigger.element() as HTMLElement
    ).getBoundingClientRect()
    const topListRect = topList.getBoundingClientRect()
    expect(
      parsePx(topList.style.getPropertyValue("--nav-indicator-x")),
    ).toBeCloseTo(productsRect.left - topListRect.left, 0)

    // Nested list inside Content must NEVER activate Nav Indicator even with indicator={true}
    const nestedList = page.getByTestId("nested-list").element() as HTMLElement
    expect(nestedList.hasAttribute("data-indicator-visible")).toBe(false)
    expect(nestedList.hasAttribute("data-indicator-instant")).toBe(false)
    expect(nestedList.style.getPropertyValue("--nav-indicator-w")).toBe("")
    expect(nestedEvents).toHaveLength(0)

    // Zero axe-core violations while open with Nav Indicator + fixed Positioner
    const nativeOpenAxe = await runAxe(document.body)
    expect(nativeOpenAxe.violations).toEqual([])

    // Close popup and move pointer/focus away -> returns to idle
    await userEvent.keyboard("{Escape}")
    await expect.element(analyticsLink).not.toBeInTheDocument()
    await userEvent.click(page.getByTestId("before-nav"))
    await expect
      .poll(() => topList.hasAttribute("data-indicator-visible"))
      .toBe(false)

    // Keyboard Tab focuses Products with :focus-visible -> reason="focus"
    beforeNavBtn.focus()
    await userEvent.tab()
    await expect
      .poll(() => topList.hasAttribute("data-indicator-visible"))
      .toBe(true)
    expect(topEvents.at(-1)?.reason).toBe("focus")

    // Move focus away, then switch to indicatorActivePolicy="rest" -> rests on active Pricing link
    beforeNavBtn.focus()
    await expect
      .poll(() => topList.hasAttribute("data-indicator-visible"))
      .toBe(false)
    await page.getByTestId("policy-rest").click()
    await expect
      .poll(() => topList.hasAttribute("data-indicator-visible"))
      .toBe(true)
    expect(topEvents.at(-1)?.reason).toBe("active")
    expect(
      parsePx(topList.style.getPropertyValue("--nav-indicator-w")),
    ).toBeCloseTo(pricingWidth, 0)

    // Live swap to Drawer (375px): adapted Drawer list has zero indicator state or callbacks
    await page.viewport(375, 812)
    const mobileTrigger = page.getByRole("button", { name: "Open Nav" })
    await expect.element(mobileTrigger).toBeVisible()
    const eventCountBeforeAdapted = topEvents.length

    await mobileTrigger.click()
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .not.toBeNull()
    const drawerPopup = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )!
    await waitForSettled(drawerPopup)

    const drawerList = page.getByTestId("top-list").element() as HTMLElement
    expect(drawerList.getAttribute("data-surface")).toBe("drawer")
    expect(drawerList.hasAttribute("data-indicator-visible")).toBe(false)
    expect(drawerList.hasAttribute("data-indicator-instant")).toBe(false)
    expect(drawerList.style.getPropertyValue("--nav-indicator-w")).toBe("")
    expect(getComputedStyle(drawerList, "::before").content).toBe("none")
    await userEvent.hover(page.getByRole("link", { name: "Pricing" }))
    await nextFrames(2)
    expect(topEvents).toHaveLength(eventCountBeforeAdapted)

    const drawerAxe = await runAxe(document.body)
    expect(drawerAxe.violations).toEqual([])

    // Live swap to Sheet (640px): adapted Sheet list also has zero indicator state, zero callbacks, and zero axe violations
    await page.viewport(640, 812)
    await expect
      .poll(() => document.querySelector('[data-slot="sheet-content"]'))
      .not.toBeNull()
    const sheetContent = document.querySelector<HTMLElement>(
      '[data-slot="sheet-content"]',
    )!
    await waitForSettled(sheetContent)

    const sheetList = page.getByTestId("top-list").element() as HTMLElement
    expect(sheetList.getAttribute("data-surface")).toBe("sheet")
    expect(sheetList.hasAttribute("data-indicator-visible")).toBe(false)
    expect(sheetList.hasAttribute("data-indicator-instant")).toBe(false)
    expect(sheetList.style.getPropertyValue("--nav-indicator-w")).toBe("")
    expect(getComputedStyle(sheetList, "::before").content).toBe("none")
    await userEvent.hover(page.getByRole("link", { name: "Pricing" }))
    await nextFrames(2)
    expect(topEvents).toHaveLength(eventCountBeforeAdapted)

    const sheetAxe = await runAxe(document.body)
    expect(sheetAxe.violations).toEqual([])
  })

  it("deduplicates wrapped ResponsiveNavigationMenuPositioner, preserves DOM identity across static<->sticky header swaps, and integrates end-to-end with real ResponsiveHeader", async () => {
    await page.viewport(1024, 720)

    function WrappedPositioner() {
      return <ResponsiveNavigationMenuPositioner data-testid="wrapped-pos" />
    }

    const fixedController = createBarRetractionLockController({
      positionMethod: "fixed",
    })
    const wrappedView = await render(
      <header className="p-3">
        <BarRetractionLockContext value={fixedController}>
          <ResponsiveNavigationMenu responsive={THREE_WAY}>
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem value="products">
                <ResponsiveNavigationMenuTrigger>
                  Products
                </ResponsiveNavigationMenuTrigger>
                <ResponsiveNavigationMenuContent>
                  <div className="w-56 p-2">
                    <ResponsiveNavigationMenuLink
                      href="#analytics"
                      onClick={(event) => event.preventDefault()}
                    >
                      Analytics
                    </ResponsiveNavigationMenuLink>
                  </div>
                </ResponsiveNavigationMenuContent>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
            <WrappedPositioner />
          </ResponsiveNavigationMenu>
        </BarRetractionLockContext>
      </header>,
    )

    await page.getByRole("button", { name: "Products" }).click()
    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()
    const wrappedPositioners = getMountedPositioners()
    expect(wrappedPositioners).toHaveLength(1)
    expect(getComputedStyle(wrappedPositioners[0]).position).toBe("fixed")
    await wrappedView.unmount()
    await expect.poll(() => getMountedPositioners().length).toBe(0)

    // Real <ResponsiveHeader> static <-> sticky Breakpoint swap preserves <ResponsiveNavigationMenu> DOM node without remount
    await page.viewport(768, 720)
    const responsiveBehavior = { base: "static", lg: "sticky" } as const
    const swapView = await render(
      <ResponsiveHeaderProvider behavior={responsiveBehavior}>
        <ResponsiveHeader data-testid="swap-header">
          <ResponsiveHeaderBar>
            <ResponsiveHeaderBrand>Acme</ResponsiveHeaderBrand>
            <ResponsiveNavigationMenu
              data-testid="swap-nav"
              responsive={{ base: "navigation-menu" }}
            >
              <ResponsiveNavigationMenuList>
                <ResponsiveNavigationMenuItem value="docs">
                  <ResponsiveNavigationMenuTrigger>
                    Docs
                  </ResponsiveNavigationMenuTrigger>
                  <ResponsiveNavigationMenuContent>
                    <div className="w-48 p-2">
                      <ResponsiveNavigationMenuLink
                        href="#guide"
                        onClick={(event) => event.preventDefault()}
                      >
                        Guide
                      </ResponsiveNavigationMenuLink>
                    </div>
                  </ResponsiveNavigationMenuContent>
                </ResponsiveNavigationMenuItem>
              </ResponsiveNavigationMenuList>
            </ResponsiveNavigationMenu>
          </ResponsiveHeaderBar>
        </ResponsiveHeader>
        <ResponsiveHeaderInset>
          <main className="h-[2200px] p-6">Content</main>
        </ResponsiveHeaderInset>
      </ResponsiveHeaderProvider>,
    )

    const navElAtStatic = page.getByTestId("swap-nav").element()
    expect(
      page.getByTestId("swap-header").element().getAttribute("data-behavior"),
    ).toBe("static")

    await page.viewport(1280, 720)
    await expect
      .poll(() =>
        page.getByTestId("swap-header").element().getAttribute("data-behavior"),
      )
      .toBe("sticky")
    expect(page.getByTestId("swap-nav").element()).toBe(navElAtStatic)
    await swapView.unmount()

    // Full real composition: <ResponsiveHeader behavior="retractable"> + <ResponsiveNavigationMenu indicator>
    await page.viewport(1024, 720)
    const e2eView = await render(
      <ResponsiveHeaderProvider behavior="retractable">
        <ResponsiveHeader data-testid="e2e-header">
          <ResponsiveHeaderBar>
            <ResponsiveHeaderBrand>Acme</ResponsiveHeaderBrand>
            <ResponsiveNavigationMenu responsive={THREE_WAY}>
              <ResponsiveNavigationMenuMobileTrigger>
                Menu
              </ResponsiveNavigationMenuMobileTrigger>
              <ResponsiveNavigationMenuList
                data-testid="e2e-nav-list"
                indicator
                indicatorActivePolicy="rest"
              >
                <ResponsiveNavigationMenuItem value="platform">
                  <ResponsiveNavigationMenuTrigger>
                    Platform
                  </ResponsiveNavigationMenuTrigger>
                  <ResponsiveNavigationMenuContent>
                    <div className="w-56 p-2">
                      <ResponsiveNavigationMenuLink
                        href="#runtime"
                        onClick={(event) => event.preventDefault()}
                      >
                        Runtime
                      </ResponsiveNavigationMenuLink>
                    </div>
                  </ResponsiveNavigationMenuContent>
                </ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuItem>
                  <ResponsiveNavigationMenuLink
                    href="#pricing"
                    active
                    aria-current="step"
                    onClick={(event) => event.preventDefault()}
                  >
                    Pricing
                  </ResponsiveNavigationMenuLink>
                </ResponsiveNavigationMenuItem>
              </ResponsiveNavigationMenuList>
            </ResponsiveNavigationMenu>
          </ResponsiveHeaderBar>
        </ResponsiveHeader>
        <ResponsiveHeaderInset>
          <main className="h-[2600px] p-6">Long page body</main>
        </ResponsiveHeaderInset>
      </ResponsiveHeaderProvider>,
    )

    const e2eHeader = page.getByTestId("e2e-header").element() as HTMLElement
    const e2eNavList = page.getByTestId("e2e-nav-list").element() as HTMLElement

    expect(
      page
        .getByRole("link", { name: "Pricing" })
        .element()
        .getAttribute("aria-current"),
    ).toBe("step")

    await expect
      .poll(() => e2eNavList.hasAttribute("data-indicator-visible"))
      .toBe(true)

    await page.getByRole("button", { name: "Platform" }).click()
    await expect
      .element(page.getByRole("link", { name: "Runtime" }))
      .toBeVisible()
    await expect.poll(() => e2eHeader.hasAttribute("data-locked")).toBe(true)
    const e2ePositioners = getMountedPositioners()
    expect(e2ePositioners).toHaveLength(1)
    expect(getComputedStyle(e2ePositioners[0]).position).toBe("fixed")

    // Scrolling downward while popup is open keeps retractable header visible (locked)
    window.scrollTo(0, 600)
    await nextFrames(4)
    expect(e2eHeader.hasAttribute("data-locked")).toBe(true)
    expect(e2eHeader.hasAttribute("data-retracted")).toBe(false)

    const e2eAxe = await runAxe(document.body)
    expect(e2eAxe.violations).toEqual([])

    // Verify adapted Drawer preserves explicit aria-current="step" when active={true}
    await page.viewport(375, 720)
    await page.getByRole("button", { name: "Menu" }).click()
    await expect
      .element(page.getByRole("link", { name: "Pricing" }))
      .toBeVisible()
    expect(
      page
        .getByRole("link", { name: "Pricing" })
        .element()
        .getAttribute("aria-current"),
    ).toBe("step")

    window.scrollTo(0, 0)
    await e2eView.unmount()
  })

  it("propagates 4-edge popupSide and positionMethod to default and custom positioners, switches list to vertical column stretch, and deduplicates landmarks with zero axe violations", async () => {
    await page.viewport(1024, 768)

    const edges: ReadonlyArray<{
      readonly popupSide: BarPopupSide
      readonly orientation: "horizontal" | "vertical"
    }> = [
      { popupSide: "bottom", orientation: "horizontal" },
      { popupSide: "top", orientation: "horizontal" },
      { popupSide: "right", orientation: "vertical" },
      { popupSide: "left", orientation: "vertical" },
    ]

    for (const { popupSide, orientation } of edges) {
      for (const mode of ["default", "custom"] as const) {
        const controller = createBarRetractionLockController({
          positionMethod: "fixed",
          popupSide,
          orientation,
          insideNavigationLandmark: true,
        })

        // Place menu in viewport center so Floating UI has ample room on all 4 sides without auto-flipping.
        const view = await render(
          <div className="flex h-screen w-screen items-center justify-center">
            <nav aria-label="Primary" className="w-48">
              <BarRetractionLockContext value={controller}>
                <ResponsiveNavigationMenu
                  data-testid="edge-nav-root"
                  responsive={THREE_WAY}
                >
                  <ResponsiveNavigationMenuList data-testid="edge-nav-list">
                    <ResponsiveNavigationMenuItem value="products">
                      <ResponsiveNavigationMenuTrigger>
                        Products
                      </ResponsiveNavigationMenuTrigger>
                      <ResponsiveNavigationMenuContent>
                        <div className="w-40 p-2">
                          <ResponsiveNavigationMenuLink
                            href="#analytics"
                            onClick={(event) => event.preventDefault()}
                          >
                            Analytics
                          </ResponsiveNavigationMenuLink>
                        </div>
                      </ResponsiveNavigationMenuContent>
                    </ResponsiveNavigationMenuItem>
                    <ResponsiveNavigationMenuItem>
                      <ResponsiveNavigationMenuLink
                        href="#pricing"
                        onClick={(event) => event.preventDefault()}
                      >
                        Pricing
                      </ResponsiveNavigationMenuLink>
                    </ResponsiveNavigationMenuItem>
                  </ResponsiveNavigationMenuList>
                  {mode === "custom" ? (
                    <ResponsiveNavigationMenuPositioner />
                  ) : null}
                </ResponsiveNavigationMenu>
              </BarRetractionLockContext>
            </nav>
          </div>,
        )

        const rootEl = page
          .getByTestId("edge-nav-root")
          .element() as HTMLElement
        const listEl = page
          .getByTestId("edge-nav-list")
          .element() as HTMLElement
        expect(rootEl.tagName).toBe("DIV")
        expect(rootEl.hasAttribute("aria-label")).toBe(false)
        expect(rootEl.hasAttribute("role")).toBe(false)

        const listStyle = getComputedStyle(listEl)
        if (orientation === "vertical") {
          expect(listStyle.flexDirection).toBe("column")
          expect(listStyle.alignItems).toBe("stretch")
        } else {
          expect(listStyle.flexDirection).toBe("row")
        }

        await page.getByRole("button", { name: "Products" }).click()
        await expect
          .element(page.getByRole("link", { name: "Analytics" }))
          .toBeVisible()

        const positioners = getMountedPositioners()
        expect(positioners).toHaveLength(1)
        expect(positioners[0].getAttribute("data-side")).toBe(popupSide)
        expect(getComputedStyle(positioners[0]).position).toBe("fixed")
        expect(controller.isLocked()).toBe(true)

        await view.unmount()
        await expect.poll(() => getMountedPositioners().length).toBe(0)
      }
    }

    // Explicit side override on custom positioner + labelled deduplicated <div> with role="group" + vertical ArrowDown roving + axe-core
    const verticalController = createBarRetractionLockController({
      positionMethod: "fixed",
      popupSide: "right",
      orientation: "vertical",
      insideNavigationLandmark: true,
    })

    const verticalView = await render(
      <div className="flex h-screen w-screen items-center justify-center">
        <nav aria-label="Workspace rail" className="w-48">
          <BarRetractionLockContext value={verticalController}>
            <ResponsiveNavigationMenu
              data-testid="labelled-dedup-root"
              aria-label="Product sections"
              responsive={THREE_WAY}
            >
              <ResponsiveNavigationMenuList data-testid="vertical-rail-list">
                <ResponsiveNavigationMenuItem value="products">
                  <ResponsiveNavigationMenuTrigger>
                    Products
                  </ResponsiveNavigationMenuTrigger>
                  <ResponsiveNavigationMenuContent>
                    <div className="w-40 p-2">
                      <ResponsiveNavigationMenuLink
                        href="#analytics"
                        onClick={(event) => event.preventDefault()}
                      >
                        Analytics
                      </ResponsiveNavigationMenuLink>
                    </div>
                  </ResponsiveNavigationMenuContent>
                </ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuItem>
                  <ResponsiveNavigationMenuLink
                    href="#pricing"
                    onClick={(event) => event.preventDefault()}
                  >
                    Pricing
                  </ResponsiveNavigationMenuLink>
                </ResponsiveNavigationMenuItem>
              </ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuPositioner side="left" />
            </ResponsiveNavigationMenu>
          </BarRetractionLockContext>
        </nav>
      </div>,
    )

    const dedupRoot = page
      .getByTestId("labelled-dedup-root")
      .element() as HTMLElement
    expect(dedupRoot.tagName).toBe("DIV")
    expect(dedupRoot.getAttribute("role")).toBe("group")
    expect(dedupRoot.getAttribute("aria-label")).toBe("Product sections")
    expect(document.querySelectorAll("nav")).toHaveLength(1)

    // ArrowDown navigates vertically from Products trigger to Pricing link
    const productsTriggerEl = page
      .getByRole("button", { name: "Products" })
      .element() as HTMLElement
    const pricingLinkEl = page
      .getByRole("link", { name: "Pricing" })
      .element() as HTMLElement
    productsTriggerEl.focus()
    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement).toBe(pricingLinkEl)

    // Explicit side="left" overrides barLock.popupSide="right"
    await page.getByRole("button", { name: "Products" }).click()
    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()
    const overridePos = getMountedPositioners()
    expect(overridePos).toHaveLength(1)
    expect(overridePos[0].getAttribute("data-side")).toBe("left")

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    await verticalView.unmount()
  })
})
