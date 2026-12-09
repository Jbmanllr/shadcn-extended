import { use, useEffect } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  AdaptiveNavigationMenu,
  AdaptiveNavigationMenuContent,
  AdaptiveNavigationMenuDescription,
  AdaptiveNavigationMenuDrilldown,
  AdaptiveNavigationMenuFooter,
  AdaptiveNavigationMenuHeader,
  AdaptiveNavigationMenuItem,
  AdaptiveNavigationMenuLink,
  AdaptiveNavigationMenuList,
  AdaptiveNavigationMenuMobileTrigger,
  AdaptiveNavigationMenuPanel,
  AdaptiveNavigationMenuPositioner,
  AdaptiveNavigationMenuTitle,
  AdaptiveNavigationMenuTrigger,
} from "@/components/ui/adaptive-navigation-menu"
import { NavigationLandmarkContext } from "@/components/ui/adaptive-navigation-menu-core"
import { runAxe } from "../../setup/axe"
import { nextFrames } from "../../setup/browser-helpers"
import { sheetSurface } from "@/components/ui/sheet-surface"

const THREE_WAY = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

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
  await page.viewport(1024, 768)
})

describe("AdaptiveNavigationMenu composition", () => {
  it("preserves ref and HTML/ARIA attributes with custom render on Accordion List/Item and strips root-only props while forwarding DOM props on nested roots", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    // 1. Custom `render` on AdaptiveNavigationMenuList and AdaptiveNavigationMenuItem on Drawer (Accordion)
    await page.viewport(375, 812)
    let listNode: HTMLElement | null = null
    let itemNode: HTMLElement | null = null

    const accordionView = await render(
      <main>
        <AdaptiveNavigationMenu
          responsive={THREE_WAY}
          sheetSurface={sheetSurface}
        >
          <AdaptiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Custom Accordion
          </AdaptiveNavigationMenuMobileTrigger>
          <AdaptiveNavigationMenuList
            ref={(el) => {
              listNode = el
            }}
            id="custom-accordion-list"
            aria-label="Primary sections"
            data-testid="custom-accordion-list"
            render={<ol data-custom-list="yes" />}
          >
            <AdaptiveNavigationMenuItem
              ref={(el) => {
                itemNode = el
              }}
              value="sec-1"
              id="custom-accordion-item"
              data-testid="custom-accordion-item"
              render={<li data-custom-item="yes" />}
            >
              <AdaptiveNavigationMenuTrigger>
                Section One
              </AdaptiveNavigationMenuTrigger>
              <AdaptiveNavigationMenuContent>
                <AdaptiveNavigationMenu
                  id="adapted-nested-root"
                  data-testid="adapted-nested-root"
                  aria-label="Nested tools"
                  responsive={THREE_WAY}
                  open={true}
                  defaultOpen={true}
                  onOpenChange={() => {}}
                  modal={false}
                  align="end"
                  drawerProps={{ showSwipeHandle: false }}
                  sheetProps={{ disablePointerDismissal: true }}
                  sheetSurface={sheetSurface}
                >
                  <AdaptiveNavigationMenuList>
                    <AdaptiveNavigationMenuItem>
                      <AdaptiveNavigationMenuLink
                        href="#nested-item"
                        onClick={(e) => e.preventDefault()}
                      >
                        Nested Item
                      </AdaptiveNavigationMenuLink>
                    </AdaptiveNavigationMenuItem>
                  </AdaptiveNavigationMenuList>
                </AdaptiveNavigationMenu>
                <span id="nested-heading">Secondary tools</span>
                <AdaptiveNavigationMenu
                  data-testid="adapted-nested-labelledby"
                  aria-labelledby="nested-heading"
                >
                  <AdaptiveNavigationMenuList>
                    <AdaptiveNavigationMenuItem>
                      <AdaptiveNavigationMenuLink
                        href="#nested-labelled"
                        onClick={(e) => e.preventDefault()}
                      >
                        Labelled Item
                      </AdaptiveNavigationMenuLink>
                    </AdaptiveNavigationMenuItem>
                  </AdaptiveNavigationMenuList>
                </AdaptiveNavigationMenu>
                <AdaptiveNavigationMenu
                  data-testid="adapted-nested-custom-render"
                  aria-label="Custom nav landmark"
                  render={<nav />}
                >
                  <AdaptiveNavigationMenuList>
                    <AdaptiveNavigationMenuItem>
                      <AdaptiveNavigationMenuLink
                        href="#nested-custom"
                        onClick={(e) => e.preventDefault()}
                      >
                        Custom Nav Item
                      </AdaptiveNavigationMenuLink>
                    </AdaptiveNavigationMenuItem>
                  </AdaptiveNavigationMenuList>
                </AdaptiveNavigationMenu>
              </AdaptiveNavigationMenuContent>
            </AdaptiveNavigationMenuItem>
          </AdaptiveNavigationMenuList>
        </AdaptiveNavigationMenu>
      </main>,
    )

    try {
      await page.getByRole("button", { name: "Open Custom Accordion" }).click()
      const listEl = page.getByTestId("custom-accordion-list").element()
      const itemEl = page.getByTestId("custom-accordion-item").element()

      expect(listEl.tagName).toBe("OL")
      expect(listEl.id).toBe("custom-accordion-list")
      expect(listEl.getAttribute("aria-label")).toBe("Primary sections")
      expect(listEl.getAttribute("data-custom-list")).toBe("yes")
      expect(listNode).toBe(listEl)

      expect(itemEl.tagName).toBe("LI")
      expect(itemEl.id).toBe("custom-accordion-item")
      expect(itemEl.getAttribute("data-custom-item")).toBe("yes")
      expect(itemNode).toBe(itemEl)

      // Expand Section One to inspect adapted nested wrapper DOM prop forwarding & root-only prop stripping
      await page.getByRole("button", { name: "Section One" }).click()
      const adaptedNestedEl = page.getByTestId("adapted-nested-root").element()
      expect(adaptedNestedEl.id).toBe("adapted-nested-root")
      expect(adaptedNestedEl.getAttribute("data-slot")).toBe(
        "adaptive-navigation-menu-nested",
      )
      expect(adaptedNestedEl.getAttribute("aria-label")).toBe("Nested tools")
      expect(adaptedNestedEl.getAttribute("role")).toBe("group")
      expect(adaptedNestedEl.hasAttribute("responsive")).toBe(false)
      expect(adaptedNestedEl.hasAttribute("open")).toBe(false)
      expect(adaptedNestedEl.hasAttribute("modal")).toBe(false)
      expect(adaptedNestedEl.hasAttribute("align")).toBe(false)
      expect(adaptedNestedEl.hasAttribute("drawerprops")).toBe(false)
      expect(adaptedNestedEl.hasAttribute("sheetprops")).toBe(false)

      const labelledByEl = page
        .getByTestId("adapted-nested-labelledby")
        .element()
      expect(labelledByEl.getAttribute("aria-labelledby")).toBe(
        "nested-heading",
      )
      expect(labelledByEl.getAttribute("role")).toBe("group")

      const customNavEl = page
        .getByTestId("adapted-nested-custom-render")
        .element()
      expect(customNavEl.tagName).toBe("NAV")
      expect(customNavEl.getAttribute("aria-label")).toBe("Custom nav landmark")
      expect(customNavEl.getAttribute("role")).toBeNull()

      await waitForSettled(
        document.querySelector<HTMLElement>('[data-slot="drawer-popup"]')!,
      )
      const nestedAriaAxe = await runAxe(document.body)
      expect(nestedAriaAxe.violations).toEqual([])
    } finally {
      await accordionView.unmount()
    }

    // 2. Native Surface nested root strips root-only props and forwards DOM props without React errors
    await page.viewport(1024, 768)
    const nativeNestedView = await render(
      <main>
        <AdaptiveNavigationMenu
          responsive={THREE_WAY}
          sheetSurface={sheetSurface}
        >
          <AdaptiveNavigationMenuList>
            <AdaptiveNavigationMenuItem value="parent">
              <AdaptiveNavigationMenuTrigger>
                Parent
              </AdaptiveNavigationMenuTrigger>
              <AdaptiveNavigationMenuContent>
                <AdaptiveNavigationMenu
                  id="native-nested-root"
                  data-testid="native-nested-root"
                  aria-label="Nested tools"
                  responsive={THREE_WAY}
                  open={true}
                  defaultOpen={true}
                  onOpenChange={() => {}}
                  modal={false}
                  align="end"
                  drawerProps={{ showSwipeHandle: false }}
                  sheetProps={{ disablePointerDismissal: true }}
                  sheetSurface={sheetSurface}
                >
                  <AdaptiveNavigationMenuList>
                    <AdaptiveNavigationMenuItem>
                      <AdaptiveNavigationMenuLink href="#sub">
                        Sub Link
                      </AdaptiveNavigationMenuLink>
                    </AdaptiveNavigationMenuItem>
                  </AdaptiveNavigationMenuList>
                </AdaptiveNavigationMenu>
              </AdaptiveNavigationMenuContent>
            </AdaptiveNavigationMenuItem>
          </AdaptiveNavigationMenuList>
        </AdaptiveNavigationMenu>
      </main>,
    )

    try {
      await page.getByRole("button", { name: "Parent" }).click()
      const nativeNestedEl = page.getByTestId("native-nested-root").element()
      expect(nativeNestedEl.id).toBe("native-nested-root")
      expect(nativeNestedEl.hasAttribute("responsive")).toBe(false)
      expect(nativeNestedEl.hasAttribute("open")).toBe(false)
      expect(nativeNestedEl.hasAttribute("modal")).toBe(false)
      expect(nativeNestedEl.hasAttribute("align")).toBe(false)
      expect(nativeNestedEl.hasAttribute("drawerprops")).toBe(false)
      expect(nativeNestedEl.hasAttribute("sheetprops")).toBe(false)
    } finally {
      await nativeNestedView.unmount()
    }

    expect(errorSpy).not.toHaveBeenCalled()
  })

  it("wires Root render, Trigger nativeButton={false}, and Content keepMounted across Surfaces with zero warnings and zero axe violations", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. Native Surface (1024px): Root render, Trigger nativeButton={false}, Content keepMounted
    await page.viewport(1024, 768)
    const nativeView = await render(
      <main>
        <AdaptiveNavigationMenu
          responsive={THREE_WAY}
          render={<section data-testid="rendered-native-root" />}
          sheetSurface={sheetSurface}
        >
          <AdaptiveNavigationMenuList>
            <AdaptiveNavigationMenuItem value="resources">
              <AdaptiveNavigationMenuTrigger
                nativeButton={false}
                render={<span data-testid="native-span-trigger" />}
              >
                Resources
              </AdaptiveNavigationMenuTrigger>
              <AdaptiveNavigationMenuContent keepMounted>
                <AdaptiveNavigationMenuLink
                  data-testid="keep-mounted-link"
                  href="#guides"
                  onClick={(e) => e.preventDefault()}
                >
                  Guides
                </AdaptiveNavigationMenuLink>
              </AdaptiveNavigationMenuContent>
            </AdaptiveNavigationMenuItem>
          </AdaptiveNavigationMenuList>
        </AdaptiveNavigationMenu>
      </main>,
    )

    try {
      const rootEl = page.getByTestId("rendered-native-root").element()
      expect(rootEl.tagName).toBe("SECTION")
      expect(rootEl.getAttribute("data-slot")).toBe("navigation-menu")

      const spanTrigger = page.getByTestId("native-span-trigger").element()
      expect(spanTrigger.tagName).toBe("SPAN")
      expect(spanTrigger.getAttribute("role")).toBe("button")
      expect(spanTrigger.getAttribute("tabindex")).toBe("0")
      expect(spanTrigger.hasAttribute("nativebutton")).toBe(false)

      // keepMounted keeps content mounted in DOM while popup is closed
      expect(
        document.querySelector('[data-testid="keep-mounted-link"]'),
      ).not.toBeNull()

      const nativeClosedAxe = await runAxe(document.body)
      expect(nativeClosedAxe.violations).toEqual([])

      await page.getByTestId("native-span-trigger").click()
      await expect.element(page.getByTestId("keep-mounted-link")).toBeVisible()
    } finally {
      await nativeView.unmount()
    }

    // 2. Adapted Accordion (Drawer 375px): Root render (top-level & nested), Trigger nativeButton={false}, keepMounted stripped
    await page.viewport(375, 812)
    const accordionView = await render(
      <main>
        <AdaptiveNavigationMenu
          responsive={THREE_WAY}
          render={<section data-testid="rendered-adapted-root" />}
          sheetSurface={sheetSurface}
        >
          <AdaptiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Parity Accordion
          </AdaptiveNavigationMenuMobileTrigger>
          <AdaptiveNavigationMenuList>
            <AdaptiveNavigationMenuItem value="docs">
              <AdaptiveNavigationMenuTrigger
                nativeButton={false}
                render={<span data-testid="accordion-span-trigger" />}
              >
                Docs
              </AdaptiveNavigationMenuTrigger>
              <AdaptiveNavigationMenuContent
                keepMounted
                data-testid="accordion-parity-content"
              >
                <AdaptiveNavigationMenu
                  render={<section data-testid="rendered-adapted-nested" />}
                >
                  <AdaptiveNavigationMenuList>
                    <AdaptiveNavigationMenuItem>
                      <AdaptiveNavigationMenuLink
                        href="#api"
                        onClick={(e) => e.preventDefault()}
                      >
                        API
                      </AdaptiveNavigationMenuLink>
                    </AdaptiveNavigationMenuItem>
                  </AdaptiveNavigationMenuList>
                </AdaptiveNavigationMenu>
              </AdaptiveNavigationMenuContent>
            </AdaptiveNavigationMenuItem>
          </AdaptiveNavigationMenuList>
        </AdaptiveNavigationMenu>
      </main>,
    )

    try {
      await page.getByRole("button", { name: "Open Parity Accordion" }).click()
      const adaptedRoot = page.getByTestId("rendered-adapted-root").element()
      expect(adaptedRoot.tagName).toBe("SECTION")

      const accTrigger = page.getByTestId("accordion-span-trigger").element()
      expect(accTrigger.tagName).toBe("SPAN")
      expect(accTrigger.getAttribute("role")).toBe("button")
      expect(accTrigger.hasAttribute("nativebutton")).toBe(false)

      await page.getByTestId("accordion-span-trigger").click()
      const nestedSection = page
        .getByTestId("rendered-adapted-nested")
        .element()
      expect(nestedSection.tagName).toBe("SECTION")
      expect(nestedSection.getAttribute("data-slot")).toBe(
        "adaptive-navigation-menu-nested",
      )
      expect(
        page
          .getByTestId("accordion-parity-content")
          .element()
          .hasAttribute("keepmounted"),
      ).toBe(false)

      await waitForSettled(
        document.querySelector<HTMLElement>('[data-slot="drawer-popup"]')!,
      )
      const accordionAxe = await runAxe(document.body)
      expect(accordionAxe.violations).toEqual([])
    } finally {
      await accordionView.unmount()
    }

    // 3. Drilldown (Sheet 640px & Drawer 375px): Trigger nativeButton={false} with keyboard Enter + click, keepMounted stripped
    await page.viewport(640, 812)
    const drilldownView = await render(
      <main>
        <AdaptiveNavigationMenuDrilldown
          responsive={THREE_WAY}
          sheetSurface={sheetSurface}
        >
          <AdaptiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Parity Drilldown
          </AdaptiveNavigationMenuMobileTrigger>
          <AdaptiveNavigationMenuList>
            <AdaptiveNavigationMenuItem value="platform">
              <AdaptiveNavigationMenuTrigger
                nativeButton={false}
                render={<span data-testid="drilldown-span-trigger" />}
              >
                Platform
              </AdaptiveNavigationMenuTrigger>
              <AdaptiveNavigationMenuContent
                keepMounted
                data-testid="drilldown-parity-content"
              >
                <AdaptiveNavigationMenuLink
                  href="#edge"
                  onClick={(e) => e.preventDefault()}
                >
                  Edge Runtime
                </AdaptiveNavigationMenuLink>
              </AdaptiveNavigationMenuContent>
            </AdaptiveNavigationMenuItem>
          </AdaptiveNavigationMenuList>
        </AdaptiveNavigationMenuDrilldown>
      </main>,
    )

    try {
      await page.getByRole("button", { name: "Open Parity Drilldown" }).click()
      const sheetSpanTrigger = page
        .getByTestId("drilldown-span-trigger")
        .element() as HTMLElement
      expect(sheetSpanTrigger.tagName).toBe("SPAN")
      expect(sheetSpanTrigger.getAttribute("role")).toBe("button")
      expect(sheetSpanTrigger.getAttribute("tabindex")).toBe("0")
      expect(sheetSpanTrigger.hasAttribute("nativebutton")).toBe(false)

      // Keyboard Enter activates non-native Sheet drilldown trigger
      sheetSpanTrigger.focus()
      await userEvent.keyboard("{Enter}")
      await expect
        .element(page.getByRole("link", { name: "Edge Runtime" }))
        .toBeVisible()
      expect(
        page
          .getByTestId("drilldown-parity-content")
          .element()
          .hasAttribute("keepmounted"),
      ).toBe(false)

      await waitForSettled(
        document.querySelector<HTMLElement>('[data-slot="sheet-content"]')!,
      )
      await waitForSettled(
        document.querySelector<HTMLElement>(
          '[data-slot="adaptive-navigation-menu-drilldown-panel"][data-state="active"]',
        )!,
      )
      const sheetAxe = await runAxe(document.body)
      expect(sheetAxe.violations).toEqual([])

      // Swap to Drawer (375px): nativeButton={false} works on DrawerTrigger too
      await page.viewport(375, 812)
      const drawerSpanTrigger = page.getByTestId("drilldown-span-trigger")
      await expect.element(drawerSpanTrigger).toBeVisible()
      expect(drawerSpanTrigger.element().tagName).toBe("SPAN")
      expect(drawerSpanTrigger.element().getAttribute("role")).toBe("button")
      await drawerSpanTrigger.click()
      await expect
        .element(page.getByRole("link", { name: "Edge Runtime" }))
        .toBeVisible()
    } finally {
      await drilldownView.unmount()
    }

    expect(warnSpy).not.toHaveBeenCalled()
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it("coordinates wrapped Header/Title/Description/Footer, Drilldown Trigger, and custom Positioner without remounts or JSX inspection", async () => {
    const counts = { hm: 0, hu: 0, fm: 0, fu: 0, pm: 0, pu: 0 }
    const q = (s: string) => document.querySelector<HTMLElement>(s)!
    function MountProbe({ slot }: { readonly slot: "h" | "f" | "p" }) {
      useEffect(() => {
        counts[`${slot}m`] += 1
        return () => void (counts[`${slot}u`] += 1)
      }, [slot])
      return null
    }
    const WrappedHeader = () => (
      <AdaptiveNavigationMenuHeader data-testid="wrapped-nav-header">
        <MountProbe slot="h" />
        <AdaptiveNavigationMenuTitle data-testid="wrapped-nav-title">
          Wrapped Navigation
        </AdaptiveNavigationMenuTitle>
        <AdaptiveNavigationMenuDescription>
          Choose a destination
        </AdaptiveNavigationMenuDescription>
      </AdaptiveNavigationMenuHeader>
    )
    const WrappedFooter = () => (
      <AdaptiveNavigationMenuFooter data-testid="wrapped-nav-footer">
        <MountProbe slot="f" />
        <Button size="sm" variant="outline">
          Sign in
        </Button>
      </AdaptiveNavigationMenuFooter>
    )
    const WrappedProductsTrigger = () => (
      <AdaptiveNavigationMenuTrigger data-testid="wrapped-drilldown-trigger">
        Wrapped Products
      </AdaptiveNavigationMenuTrigger>
    )
    const WrappedPositioner = () => (
      <AdaptiveNavigationMenuPositioner align="end" />
    )

    // 1. Standalone desktop with wrapped Positioner keeps one stable <nav> node (zero root swap/remount)
    await page.viewport(1024, 768)
    const attachedNavs: HTMLElement[] = []
    const desktopView = await render(
      <main>
        <AdaptiveNavigationMenu
          responsive={THREE_WAY}
          ref={(n) => void (n && attachedNavs.push(n))}
          sheetSurface={sheetSurface}
        >
          <MountProbe slot="p" />
          <AdaptiveNavigationMenuList>
            <AdaptiveNavigationMenuItem value="docs">
              <AdaptiveNavigationMenuTrigger>
                Docs
              </AdaptiveNavigationMenuTrigger>
              <AdaptiveNavigationMenuContent>
                <AdaptiveNavigationMenuLink href="#guide">
                  Guide
                </AdaptiveNavigationMenuLink>
              </AdaptiveNavigationMenuContent>
            </AdaptiveNavigationMenuItem>
          </AdaptiveNavigationMenuList>
          <WrappedPositioner />
        </AdaptiveNavigationMenu>
      </main>,
    )
    try {
      await nextFrames(2)
      expect(attachedNavs).toEqual([q('[data-slot="navigation-menu"]')])
      expect([counts.pm, counts.pu]).toEqual([1, 0])
    } finally {
      await desktopView.unmount()
    }

    // 2. Sheet (640px) with Drilldown + wrapped Header/Footer/Trigger: single mount inside portals, no remount on rerender
    await page.viewport(640, 812)
    const renderSheet = (tick: number) => (
      <main data-tick={tick}>
        <AdaptiveNavigationMenuDrilldown
          responsive={THREE_WAY}
          sheetSurface={sheetSurface}
        >
          <AdaptiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Wrapped Sheet
          </AdaptiveNavigationMenuMobileTrigger>
          <AdaptiveNavigationMenuPanel>
            <WrappedHeader />
            <AdaptiveNavigationMenuList>
              <AdaptiveNavigationMenuItem value="products">
                <WrappedProductsTrigger />
                <AdaptiveNavigationMenuContent>
                  <AdaptiveNavigationMenuLink
                    href="#cloud"
                    onClick={(e) => e.preventDefault()}
                  >
                    Cloud
                  </AdaptiveNavigationMenuLink>
                </AdaptiveNavigationMenuContent>
              </AdaptiveNavigationMenuItem>
            </AdaptiveNavigationMenuList>
            <WrappedFooter />
          </AdaptiveNavigationMenuPanel>
        </AdaptiveNavigationMenuDrilldown>
      </main>
    )
    const view = await render(renderSheet(0))
    try {
      await page.getByRole("button", { name: "Open Wrapped Sheet" }).click()
      await expect.element(page.getByTestId("wrapped-nav-header")).toBeVisible()
      await expect.element(page.getByTestId("wrapped-nav-footer")).toBeVisible()
      await view.rerender(renderSheet(1))
      await nextFrames(2)
      expect([counts.hm, counts.hu, counts.fm, counts.fu]).toEqual([1, 0, 1, 0])

      const headerEl = page.getByTestId("wrapped-nav-header").element()
      const footerEl = page.getByTestId("wrapped-nav-footer").element()
      const bodyEl = q('[data-slot="adaptive-navigation-menu-body"]')
      const sheetPopup = q('[data-slot="sheet-content"]')
      expect(bodyEl.contains(headerEl)).toBe(false)
      expect(bodyEl.contains(footerEl)).toBe(false)
      expect(sheetPopup.contains(headerEl)).toBe(true)
      expect(sheetPopup.contains(footerEl)).toBe(true)
      expect(bodyEl.className).not.toContain("pt-12")
      expect(sheetPopup.getAttribute("aria-label")).toBeNull()

      await page.getByTestId("wrapped-drilldown-trigger").click()
      await expect
        .element(page.getByRole("link", { name: "Cloud" }))
        .toBeVisible()
      expect(q('[data-drilldown-part="sub-title"]').textContent?.trim()).toBe(
        "Wrapped Products",
      )
      await waitForSettled(sheetPopup)
      expect((await runAxe(document.body)).violations).toEqual([])
    } finally {
      await view.unmount()
    }
  })

  it("mounts Pass-1 Positioner, stabilizes navProps, warns in useEffect, and resolves Drilldown title without Pass-2 bounce", async () => {
    await page.viewport(1024, 768)

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const observedLandmarkValues: unknown[] = []

    function LandmarkObserver() {
      observedLandmarkValues.push(use(NavigationLandmarkContext))
      return null
    }

    const renderNative = (tick: number) => (
      <main data-tick={tick}>
        <AdaptiveNavigationMenu
          id="stable-nav-id"
          data-testid="stable-nav"
          aria-label="Workspace navigation"
          responsive={THREE_WAY}
          sheetSurface={sheetSurface}
        >
          <LandmarkObserver />
          <AdaptiveNavigationMenuList>
            <AdaptiveNavigationMenuItem value="products">
              <AdaptiveNavigationMenuTrigger>
                Products
              </AdaptiveNavigationMenuTrigger>
              <AdaptiveNavigationMenuContent>
                <AdaptiveNavigationMenuLink
                  href="#analytics"
                  onClick={(e) => e.preventDefault()}
                >
                  Analytics
                </AdaptiveNavigationMenuLink>
                <AdaptiveNavigationMenu aria-label="Nested tools">
                  <AdaptiveNavigationMenuList data-testid="nested-start-list">
                    <AdaptiveNavigationMenuItem value="sdks">
                      <AdaptiveNavigationMenuTrigger>
                        SDKs
                      </AdaptiveNavigationMenuTrigger>
                      <AdaptiveNavigationMenuContent>
                        <AdaptiveNavigationMenuLink href="#ts">
                          TypeScript
                        </AdaptiveNavigationMenuLink>
                      </AdaptiveNavigationMenuContent>
                    </AdaptiveNavigationMenuItem>
                  </AdaptiveNavigationMenuList>
                </AdaptiveNavigationMenu>
              </AdaptiveNavigationMenuContent>
            </AdaptiveNavigationMenuItem>
          </AdaptiveNavigationMenuList>
        </AdaptiveNavigationMenu>
      </main>
    )

    const nativeView = await render(renderNative(0))
    try {
      await nextFrames(3)
      // Single mount render of root + context consumer (zero unconditional Pass-2 positioner commit)
      expect(observedLandmarkValues).toHaveLength(1)

      // Redundant "navigation" warning fires once in useEffect on mount
      const redundantWarns = warnSpy.mock.calls.filter(([msg]) =>
        String(msg).includes("Workspace navigation"),
      )
      expect(redundantWarns).toHaveLength(1)

      // Rerender with identical extra DOM navProps keeps landmarkContextValue referentially stable
      const beforeRef =
        observedLandmarkValues[observedLandmarkValues.length - 1]
      await nativeView.rerender(renderNative(1))
      await nextFrames(2)
      const afterRef = observedLandmarkValues[observedLandmarkValues.length - 1]
      expect(afterRef).toBe(beforeRef)

      // Default Pass-1 positioner opens popup cleanly and nested list aligns start-aligned (not centered)
      await page.getByRole("button", { name: "Products" }).click()
      await expect
        .element(page.getByRole("link", { name: "Analytics" }))
        .toBeVisible()
      const nestedList = page.getByTestId("nested-start-list").element()
      expect(nestedList.className).toContain("justify-start")
      const sdksLeft = page
        .getByRole("button", { name: "SDKs" })
        .element()
        .getBoundingClientRect().left
      expect(
        Math.abs(sdksLeft - nestedList.getBoundingClientRect().left),
      ).toBeLessThanOrEqual(2)
    } finally {
      await nativeView.unmount()
      warnSpy.mockRestore()
    }

    // Drilldown Drawer resolves trigger title on Pass 1 (title already "Docs" when header mounts, never empty fallback)
    await page.viewport(375, 812)
    const observedSubTitles: string[] = []
    const titleObserver = new MutationObserver(() => {
      const subTitle = document.querySelector<HTMLElement>(
        '[data-drilldown-part="sub-title"]',
      )
      if (subTitle !== null) {
        observedSubTitles.push(subTitle.textContent?.trim() ?? "")
      }
    })
    titleObserver.observe(document.body, { childList: true, subtree: true })

    const drillView = await render(
      <main>
        <AdaptiveNavigationMenuDrilldown
          responsive={THREE_WAY}
          sheetSurface={sheetSurface}
        >
          <AdaptiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Pass1 Drilldown
          </AdaptiveNavigationMenuMobileTrigger>
          <AdaptiveNavigationMenuList>
            <AdaptiveNavigationMenuItem value="docs">
              <AdaptiveNavigationMenuTrigger>
                Docs
              </AdaptiveNavigationMenuTrigger>
              <AdaptiveNavigationMenuContent>
                <AdaptiveNavigationMenuLink
                  href="#start"
                  onClick={(e) => e.preventDefault()}
                >
                  Quick Start
                </AdaptiveNavigationMenuLink>
              </AdaptiveNavigationMenuContent>
            </AdaptiveNavigationMenuItem>
          </AdaptiveNavigationMenuList>
        </AdaptiveNavigationMenuDrilldown>
      </main>,
    )
    try {
      await page.getByRole("button", { name: "Open Pass1 Drilldown" }).click()
      await expect
        .element(page.getByRole("button", { name: "Docs" }))
        .toBeVisible()
      observedSubTitles.length = 0
      await page.getByRole("button", { name: "Docs" }).click()
      await expect
        .element(page.getByRole("heading", { name: "Docs" }))
        .toBeVisible()
      await nextFrames(2)
      expect(observedSubTitles.length).toBeGreaterThan(0)
      expect(observedSubTitles[0]).toBe("Docs")
      expect(observedSubTitles).not.toContain("")
      expect(observedSubTitles).not.toContain("Submenu")
    } finally {
      titleObserver.disconnect()
      await drillView.unmount()
    }
  })

  it("prevents Pass-1/late custom positioner clobber, cross-level value collision, closeAll double-fire, and controlled Sheet reset", async () => {
    const byBtn = (name: string) => page.getByRole("button", { name })
    const byLink = (name: string) => page.getByRole("link", { name })
    const stop = (e: { preventDefault: () => void }) => e.preventDefault()

    // 1. Custom positioner mounted on Pass 1 & dynamically while open + single closeAll onValueChange
    await page.viewport(1024, 768)
    const nativeEvents: Array<{ val: string | null; reason: string }> = []
    const Item = AdaptiveNavigationMenuItem
    const Trig = AdaptiveNavigationMenuTrigger
    const Cont = AdaptiveNavigationMenuContent
    const Link = AdaptiveNavigationMenuLink
    const List = AdaptiveNavigationMenuList
    const Drill = AdaptiveNavigationMenuDrilldown
    const renderPos = (customPos: boolean) => (
      <AdaptiveNavigationMenu
        defaultValue="products"
        responsive={THREE_WAY}
        onValueChange={(val, d) => nativeEvents.push({ val, reason: d.reason })}
        sheetSurface={sheetSurface}
      >
        <List>
          <Item value="products">
            <Trig>Products</Trig>
            <Cont>
              <Link href="#p">Popup Item</Link>
            </Cont>
          </Item>
          <Item>
            <Link href="#top">Top Link</Link>
          </Item>
        </List>
        {customPos && <AdaptiveNavigationMenuPositioner />}
      </AdaptiveNavigationMenu>
    )
    for (const startCustom of [true, false]) {
      const v = await render(renderPos(startCustom))
      try {
        await expect.element(byLink("Popup Item")).toBeVisible()
        if (startCustom) {
          await byLink("Popup Item").click()
          expect(nativeEvents).toEqual([{ val: null, reason: "link-press" }])
          await byLink("Top Link").click()
          expect(nativeEvents).toHaveLength(1)
        } else {
          await v.rerender(renderPos(true))
          await expect.element(byLink("Popup Item")).toBeVisible()
        }
      } finally {
        await v.unmount()
      }
    }

    // 2. Cross-level "settings" Sheet drilldown isolation + controlled open preservation + single uncontrolled close reset
    await page.viewport(680, 844)
    const nestedCalls: Array<string | null> = []
    const renderCollision = (controlledOpen?: boolean) => (
      <Drill
        open={controlledOpen}
        defaultOpen={controlledOpen === undefined ? true : undefined}
        responsive={THREE_WAY}
        sheetSurface={sheetSurface}
      >
        <List>
          <Item value="settings">
            <Trig>Account Settings</Trig>
            <Cont>
              <Drill onValueChange={(v) => nestedCalls.push(v)}>
                <List>
                  <Item value="settings">
                    <Trig>Nested Settings</Trig>
                    <Cont>
                      <Link href="#deep" onClick={stop}>
                        Deep Security
                      </Link>
                    </Cont>
                  </Item>
                </List>
              </Drill>
            </Cont>
          </Item>
        </List>
      </Drill>
    )
    for (const controlled of [true, undefined] as const) {
      nestedCalls.length = 0
      const v = await render(renderCollision(controlled))
      try {
        await byBtn("Account Settings").click()
        const nestedBtn = byBtn("Nested Settings")
        await expect.element(nestedBtn).toBeVisible()
        expect(nestedBtn.element().getAttribute("aria-expanded")).toBe("false")
        await nestedBtn.click()
        await expect.element(byLink("Deep Security")).toBeVisible()
        expect(nestedCalls).toEqual(["settings"])
        await byBtn("Close").click()
        if (controlled) {
          await expect.element(byLink("Deep Security")).toBeVisible()
          expect(nestedCalls).toEqual(["settings"])
          await byBtn("Back").click()
          await expect.element(nestedBtn).toBeVisible()
        } else {
          await expect
            .poll(() => document.querySelector('[data-slot="sheet-content"]'))
            .toBeNull()
        }
        expect(nestedCalls).toEqual(["settings", null])
      } finally {
        await v.unmount()
      }
    }
  })
})
