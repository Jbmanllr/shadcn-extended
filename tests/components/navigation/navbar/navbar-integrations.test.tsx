import { useMemo } from "react"
import { NavigationMenu as NavigationMenuPrimitive } from "@base-ui/react/navigation-menu"
import {
  BellIcon,
  CompassIcon,
  FolderKanbanIcon,
  HomeIcon,
  LayersIcon,
  MenuIcon,
  MoreHorizontalIcon,
  PanelBottomIcon,
  SettingsIcon,
  XIcon,
} from "lucide-react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, server, userEvent } from "vitest/browser"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  createNavbarHandle,
  Navbar,
  NavbarActions,
  NavbarBrand,
  NavbarClose,
  NavbarContent,
  NavbarInset,
  NavbarItem,
  NavbarLabel,
  NavbarLayout,
  NavbarLink,
  NavbarList,
  NavbarNav,
  NavbarProvider,
  NavbarTrigger,
  type BarItemDisplay,
  type BarPopupSide,
} from "@/components/ui/shadcn-extended/navbar"
import {
  NavLink,
  NavList,
  NavSection,
  useNavListSession,
  type NavListMode,
} from "@/components/ui/shadcn-extended/nav-list"
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuPositioner,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import {
  useBarRetractionLock,
  useBarRetractionLockContext,
} from "@/lib/bar-retraction-lock-context"
import type { EdgeDirection } from "@/lib/responsive-config"
import { NavbarDemo } from "../../../../registry/shadcn/examples/navigation/navbar-demo"
import { runAxe } from "../../../setup/axe"
import {
  emulateFineDesktop,
  nextFrames,
  parsePx,
  resetEmulation,
  scrollElementTo,
  scrollWindowTo,
  waitForNoEndingOverlays,
} from "../../../setup/browser-helpers"

const THREE_WAY_MENU = {
  base: "drawer",
  sm: "sheet",
  md: "navigation-menu",
} as const

const EXPECTED_POPUP_SIDE: Readonly<Record<EdgeDirection, BarPopupSide>> = {
  top: "bottom",
  bottom: "top",
  left: "right",
  right: "left",
}

function getMountedPositioners(): HTMLElement[] {
  return Array.from(
    document.querySelectorAll<HTMLElement>("div[data-side][data-align]"),
  )
}

async function waitForTransitionsSettled(): Promise<void> {
  await expect
    .poll(() =>
      document.querySelector("[data-starting-style], [data-ending-style]"),
    )
    .toBeNull()
  await nextFrames(2)
}

function AdaptiveNavbarMenu({
  mode = "accordion",
  entry = "menu",
  ariaLabel,
  rootTestId,
  listTestId,
  positionerTestId,
  withTriggerIcon = false,
  simpleLinkLabel,
}: {
  readonly mode?: NavListMode
  readonly entry?: "menu" | "sections"
  readonly ariaLabel?: string
  readonly rootTestId?: string
  readonly listTestId?: string
  readonly positionerTestId?: string
  readonly withTriggerIcon?: boolean
  readonly simpleLinkLabel?: string
}) {
  const barCtx = useBarRetractionLockContext()
  const overlay = useAdaptiveOverlay({
    nativeSurface: "navigation-menu",
    responsive: THREE_WAY_MENU,
  })
  useBarRetractionLock(overlay)

  const orientation = barCtx?.orientation ?? "horizontal"
  const insideNav = barCtx?.insideNavigationLandmark ?? false

  const items =
    simpleLinkLabel !== undefined ? (
      <NavLink
        href={`#${simpleLinkLabel.toLowerCase().replace(/\s+/g, "-")}`}
        onClick={(event) => event.preventDefault()}
      >
        {simpleLinkLabel}
      </NavLink>
    ) : (
      <>
        <NavSection
          value="products"
          title={<NavbarLabel>Products</NavbarLabel>}
        >
          <NavLink
            href="#analytics"
            onClick={(event) => event.preventDefault()}
          >
            Analytics
          </NavLink>
        </NavSection>
        <NavLink
          active
          href="#pricing"
          onClick={(event) => event.preventDefault()}
        >
          <NavbarLabel>Pricing</NavbarLabel>
        </NavLink>
      </>
    )

  const nav = useNavListSession(overlay, items, { entry, mode })
  return (
    <Adaptive
      overlay={overlay}
      base={
        <Drawer {...nav.root} swipeDirection={overlay.drawerSwipeDirection}>
          {nav.triggers ?? (
            <DrawerTrigger
              {...overlay.trigger}
              render={
                <Button
                  variant="outline"
                  size="sm"
                  data-testid="mobile-menu-trigger"
                />
              }
            >
              {withTriggerIcon ? (
                <MenuIcon data-icon="inline-start" aria-hidden="true" />
              ) : null}
              Menu
            </DrawerTrigger>
          )}
          <DrawerContent {...nav.content}>
            <DrawerHeader>
              <DrawerTitle>Navigation</DrawerTitle>
            </DrawerHeader>
            <div className="p-4 pt-2">
              <NavList {...nav.list} />
            </div>
          </DrawerContent>
        </Drawer>
      }
      sm={
        <Sheet {...nav.root}>
          {nav.triggers ?? (
            <SheetTrigger
              {...overlay.trigger}
              render={
                <Button
                  variant="outline"
                  size="sm"
                  data-testid="mobile-menu-trigger"
                />
              }
            >
              {withTriggerIcon ? (
                <MenuIcon data-icon="inline-start" aria-hidden="true" />
              ) : null}
              Menu
            </SheetTrigger>
          )}
          <SheetContent {...nav.content} side={overlay.edge ?? "right"}>
            <SheetHeader>
              <SheetTitle>Navigation</SheetTitle>
            </SheetHeader>
            <div className="p-4 pt-2">
              <NavList {...nav.list} />
            </div>
          </SheetContent>
        </Sheet>
      }
      md={
        nav.native && (
          <NavigationMenuPrimitive.Root
            data-slot="navigation-menu"
            data-testid={rootTestId}
            {...nav.native}
            orientation={orientation}
            render={insideNav ? <div /> : undefined}
            role={insideNav && ariaLabel !== undefined ? "group" : undefined}
            aria-label={ariaLabel}
            className="group/navigation-menu relative flex max-w-max flex-1 items-center justify-center"
          >
            <NavigationMenuList
              data-testid={listTestId}
              className={
                orientation === "vertical"
                  ? "flex-col items-stretch"
                  : undefined
              }
            >
              {nav.nativeItems}
            </NavigationMenuList>
            <NavigationMenuPositioner
              data-testid={positionerTestId}
              positionMethod={barCtx?.positionMethod ?? "absolute"}
              side={barCtx?.popupSide ?? "bottom"}
            />
          </NavigationMenuPrimitive.Root>
        )
      }
    />
  )
}

afterEach(async () => {
  vi.restoreAllMocks()
  document.cookie = "sidebar_state=; path=/; max-age=0"
  window.scrollTo({ top: 0, behavior: "instant" })
  await resetEmulation()
  await page.viewport(1280, 800)
  await nextFrames(2)
})

describe("Navbar 4-Edge Integrations across Chromium and WebKit", () => {
  it("propagates fixed positionMethod, popupSide, data-side, and vertical list across 4 edges", async () => {
    await emulateFineDesktop(1280, 800)

    const edges: readonly EdgeDirection[] = ["top", "bottom", "left", "right"]

    const renderFourEdgeMenu = (
      edge: EdgeDirection,
      useCustomPositioner: boolean,
    ) => (
      <NavbarProvider
        edge={edge}
        flow={edge === "top" ? "inline" : "overlay"}
        chrome={edge === "left" || edge === "right" ? "pill" : "full"}
        edgeOffset={edge === "left" || edge === "right" ? "sm" : "none"}
        landmark="navigation"
      >
        <NavbarLayout>
          <Navbar data-testid="four-edge-navbar" aria-label={`Primary ${edge}`}>
            <NavbarContent>
              <AdaptiveNavbarMenu
                listTestId="four-edge-menu-list"
                positionerTestId={
                  useCustomPositioner ? "wrapped-custom-positioner" : undefined
                }
              />
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main className="min-h-screen p-8">
              <h1>4-Edge Menu Host ({edge})</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>
    )

    const { rerender } = await render(renderFourEdgeMenu("top", false))

    for (const useCustomPositioner of [false, true]) {
      for (const edge of edges) {
        await rerender(renderFourEdgeMenu(edge, useCustomPositioner))
        await nextFrames(2)

        const listEl = page
          .getByTestId("four-edge-menu-list")
          .element() as HTMLElement
        const productsTrigger = page.getByRole("button", { name: "Products" })
        const pricingLink = page.getByRole("link", { name: "Pricing" })

        const isVertical = edge === "left" || edge === "right"
        expect(getComputedStyle(listEl).flexDirection).toBe(
          isVertical ? "column" : "row",
        )

        const triggerRect = productsTrigger.element().getBoundingClientRect()
        const pricingRect = pricingLink.element().getBoundingClientRect()
        if (isVertical) {
          expect(pricingRect.top).toBeGreaterThanOrEqual(triggerRect.bottom - 2)
        } else {
          expect(pricingRect.left).toBeGreaterThanOrEqual(triggerRect.right - 2)
        }

        await productsTrigger.click()
        await expect
          .element(page.getByRole("link", { name: "Analytics" }))
          .toBeVisible()
        await waitForTransitionsSettled()

        const positioners = getMountedPositioners()
        expect(positioners).toHaveLength(1)
        const positioner = positioners[0]
        expect(getComputedStyle(positioner).position).toBe("fixed")
        expect(positioner.getAttribute("data-side")).toBe(
          EXPECTED_POPUP_SIDE[edge],
        )

        if (useCustomPositioner) {
          expect(positioner.getAttribute("data-testid")).toBe(
            "wrapped-custom-positioner",
          )
        }

        const axeResults = await runAxe(document.body)
        expect(axeResults.violations).toEqual([])

        await userEvent.keyboard("{Escape}")
        await waitForNoEndingOverlays()
        await nextFrames(2)
      }
    }

    await rerender(
      <Navbar edge="top" behavior="static" landmark="banner">
        <NavbarContent>
          <AdaptiveNavbarMenu
            ariaLabel="Static top sections"
            positionerTestId="static-custom-positioner"
          />
        </NavbarContent>
      </Navbar>,
    )
    await nextFrames(2)

    await page.getByRole("button", { name: "Products" }).click()
    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()
    const staticPositioner = page
      .getByTestId("static-custom-positioner")
      .element() as HTMLElement
    expect(getComputedStyle(staticPositioner).position).toBe("absolute")
    expect(staticPositioner.getAttribute("data-side")).toBe("bottom")
  })

  it.each(["top", "bottom", "left", "right"] as const)(
    "holds one session at the %s edge while its trigger changes",
    async (edge) => {
      await emulateFineDesktop(1200, 800)
      const app = (entry: "menu" | "sections") => (
        <NavbarProvider
          edge={edge}
          flow="overlay"
          behavior="retractable"
          landmark="navigation"
          retract={{
            threshold: 32,
            revealAtTop: 16,
            hideDelta: 12,
            showDelta: 12,
            minVelocity: 0,
          }}
        >
          <NavbarLayout>
            <Navbar aria-label="Site" data-testid="bar">
              <NavbarContent>
                <AdaptiveNavbarMenu entry={entry} />
              </NavbarContent>
            </Navbar>
            <NavbarInset>
              <main style={{ height: 2600 }}>
                <button type="button" data-testid="leave">
                  Skip
                </button>
              </main>
            </NavbarInset>
          </NavbarLayout>
        </NavbarProvider>
      )
      const view = await render(app("menu"))
      const bar = page.getByTestId("bar")
      const products = page.getByRole("button", { name: "Products" })
      const analytics = page.getByRole("link", { name: "Analytics" })
      for (const entry of ["menu", "sections"] as const) {
        await scrollWindowTo(0, 3)
        await page.viewport(1200, 800)
        await view.rerender(app(entry))
        await products.click()
        await expect.element(analytics).toBeVisible()
        analytics.element().focus()
        const actualBar = bar.element()
        await expect.element(bar).toHaveAttribute("data-locked")
        const changes: MutationRecord[] = []
        const watch = new MutationObserver((records) =>
          changes.push(...records),
        )
        watch.observe(actualBar, {
          attributes: true,
          attributeFilter: ["data-locked"],
        })
        try {
          await page.viewport(680, 800)
          await expect
            .element(page.getByRole("dialog"), { timeout: 1500 })
            .toBeVisible()
          await expect.element(analytics).toHaveFocus()
          await page.viewport(390, 844)
          await expect
            .element(page.getByRole("dialog"))
            .toHaveAttribute("data-swipe-direction", "down")
          await expect.element(analytics).toHaveFocus()
          await scrollWindowTo(210, 3)
          expect(actualBar).not.toHaveAttribute("data-retracted")
          expect(changes).toHaveLength(0)
          await userEvent.keyboard("{Escape}")
          await waitForNoEndingOverlays()
          const target =
            entry === "menu"
              ? page.getByRole("button", { name: "Menu" })
              : products
          await expect.element(target).toHaveFocus()
          await expect.element(target).toBeVisible()
          if (entry === "sections")
            await expect
              .element(page.getByRole("link", { name: "Pricing" }))
              .toHaveAttribute("aria-current", "page")
          page.getByTestId("leave").element().focus({ preventScroll: true })
          await expect.element(bar).not.toHaveAttribute("data-locked")
          await scrollWindowTo(480, 4)
          await expect.element(bar).toHaveAttribute("data-retracted")
        } finally {
          watch.disconnect()
        }
      }
    },
  )

  it("holds Retraction Lock across popups, Sheets, and Drawers on all 4 retractable edges", async () => {
    await emulateFineDesktop(1280, 800)

    const edges: readonly EdgeDirection[] = ["top", "bottom", "left", "right"]

    const renderRetractableEdge = (
      edge: EdgeDirection,
      useDrilldown = false,
    ) => (
      <NavbarProvider
        edge={edge}
        flow="overlay"
        chrome={edge === "left" || edge === "right" ? "pill" : "full"}
        fill="solid"
        edgeOffset={edge === "left" || edge === "right" ? "sm" : "none"}
        behavior="retractable"
        retract={{
          threshold: 32,
          revealAtTop: 16,
          hideDelta: 12,
          showDelta: 12,
          minVelocity: 0,
          showOnScrollUp: true,
        }}
        landmark="navigation"
      >
        <NavbarLayout>
          <Navbar data-testid="retractable-bar" aria-label={`Bar ${edge}`}>
            <NavbarContent>
              <NavbarBrand>Acme</NavbarBrand>
              <AdaptiveNavbarMenu
                mode={useDrilldown ? "drilldown" : "accordion"}
                withTriggerIcon
              />
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main style={{ height: 2600 }} className="p-8 pt-24">
              <h1>Scrollable Retraction Lock Canvas ({edge})</h1>
              <button type="button" data-testid="outside-neutral">
                Neutral Button
              </button>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>
    )

    const { rerender } = await render(renderRetractableEdge("top", false))

    // 1. Desktop Native Surface popup lock across all 4 edges
    for (const edge of edges) {
      await scrollWindowTo(0, 2)
      await rerender(renderRetractableEdge(edge, false))
      await nextFrames(2)

      const barEl = page.getByTestId("retractable-bar").element() as HTMLElement
      expect(barEl.hasAttribute("data-locked")).toBe(false)

      await page.getByRole("button", { name: "Products" }).click()
      await expect
        .element(page.getByRole("link", { name: "Analytics" }))
        .toBeVisible()
      await expect.poll(() => barEl.hasAttribute("data-locked")).toBe(true)

      // Scroll downward while popup is open -> Retraction Lock prevents retraction
      await scrollWindowTo(220, 3)
      expect(barEl.hasAttribute("data-retracted")).toBe(false)
      expect(barEl.hasAttribute("inert")).toBe(false)

      // Close popup and click neutral outside button so focus leaves bar -> scrolling further retracts
      await page.getByTestId("outside-neutral").click()
      await waitForNoEndingOverlays()
      await expect.poll(() => barEl.hasAttribute("data-locked")).toBe(false)

      await scrollWindowTo(380, 4)
      await expect.poll(() => barEl.hasAttribute("data-retracted")).toBe(true)
    }

    // 2. Adapted Sheet (`sm`: 680x800) and Drawer (`base`: 390x844) across Accordion & Drilldown
    for (const useDrilldown of [false, true]) {
      for (const [width, height] of [
        [680, 800],
        [390, 844],
      ] as const) {
        await page.viewport(width, height)
        await scrollWindowTo(0, 2)
        await rerender(renderRetractableEdge("bottom", useDrilldown))
        await nextFrames(3)

        const barEl = page
          .getByTestId("retractable-bar")
          .element() as HTMLElement
        await page.getByTestId("mobile-menu-trigger").click()
        await waitForTransitionsSettled()

        await expect.poll(() => barEl.hasAttribute("data-locked")).toBe(true)
        await scrollWindowTo(220, 3)
        expect(barEl.hasAttribute("data-retracted")).toBe(false)

        await userEvent.keyboard("{Escape}")
        await waitForNoEndingOverlays()
        // Escape restores keyboard focus (:focus-visible) to trigger inside bar; moving focus outside releases lock
        await page.getByTestId("outside-neutral").click()
        await expect.poll(() => barEl.hasAttribute("data-locked")).toBe(false)

        await scrollWindowTo(380, 4)
        await expect.poll(() => barEl.hasAttribute("data-retracted")).toBe(true)
      }
    }
  })

  it("deduplicates nested <nav> with role='group' strictly on labelled <div> without demoting <main> <nav>", async () => {
    await emulateFineDesktop(1280, 800)

    await render(
      <NavbarProvider edge="top" preset="solid" landmark="navigation">
        <NavbarLayout>
          <Navbar data-testid="outer-nav-bar" aria-label="Primary">
            <NavbarContent>
              <NavbarBrand>Acme</NavbarBrand>
              <AdaptiveNavbarMenu
                rootTestId="unlabelled-dedup-menu"
                simpleLinkLabel="Overview"
              />
              <AdaptiveNavbarMenu
                rootTestId="labelled-dedup-menu"
                ariaLabel="Product sections"
                simpleLinkLabel="Docs"
              />
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main className="p-8">
              <h1>Landmark Deduplication Verification</h1>
              <AdaptiveNavbarMenu
                rootTestId="standalone-main-menu"
                ariaLabel="In-page sections"
                simpleLinkLabel="API Reference"
              />
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>,
    )

    await nextFrames(2)

    const outerBarEl = page
      .getByTestId("outer-nav-bar")
      .element() as HTMLElement
    const unlabelledMenuEl = page
      .getByTestId("unlabelled-dedup-menu")
      .element() as HTMLElement
    const labelledMenuEl = page
      .getByTestId("labelled-dedup-menu")
      .element() as HTMLElement
    const standaloneMenuEl = page
      .getByTestId("standalone-main-menu")
      .element() as HTMLElement

    // Outer Navbar is a <nav>; inner menus are deduplicated to <div> (zero <nav> inside <nav>)
    expect(outerBarEl.tagName).toBe("NAV")
    expect(outerBarEl.querySelectorAll("nav")).toHaveLength(0)

    // Unlabelled deduplicated menu: generic <div>, no aria-label, no role="group"
    expect(unlabelledMenuEl.tagName).toBe("DIV")
    expect(unlabelledMenuEl.hasAttribute("aria-label")).toBe(false)
    expect(unlabelledMenuEl.hasAttribute("role")).toBe(false)

    // Labelled deduplicated menu: <div role="group" aria-label="Product sections">
    expect(labelledMenuEl.tagName).toBe("DIV")
    expect(labelledMenuEl.getAttribute("role")).toBe("group")
    expect(labelledMenuEl.getAttribute("aria-label")).toBe("Product sections")

    // Standalone menu inside <main>: preserved as <nav aria-label="In-page sections"> without role="group"
    expect(standaloneMenuEl.tagName).toBe("NAV")
    expect(standaloneMenuEl.getAttribute("aria-label")).toBe("In-page sections")
    expect(standaloneMenuEl.hasAttribute("role")).toBe(false)

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])
  })

  it("composes stock NavigationMenu with NavbarLabel Bar Item Display and zero double <nav>", async () => {
    await emulateFineDesktop(1280, 800)

    const renderStockMenu = (
      itemDisplay: BarItemDisplay,
      landmarkMode: "banner" | "navigation",
    ) => (
      <NavbarProvider
        edge="top"
        preset="solid"
        itemDisplay={itemDisplay}
        landmark={landmarkMode}
      >
        <NavbarLayout>
          <Navbar
            data-testid="stock-menu-navbar"
            {...(landmarkMode === "navigation"
              ? { "aria-label": "Primary" }
              : {})}
          >
            <NavbarContent>
              <NavbarBrand>Acme</NavbarBrand>
              <NavigationMenu
                data-testid="stock-nav-menu"
                {...(landmarkMode === "banner"
                  ? { "aria-label": "Site sections" }
                  : { render: <div /> })}
              >
                <NavigationMenuList>
                  <NavigationMenuItem value="platform">
                    <NavigationMenuTrigger data-testid="stock-trigger">
                      <CompassIcon
                        data-testid="trigger-leading-icon"
                        aria-hidden="true"
                      />
                      <NavbarLabel data-testid="trigger-label">
                        Platform
                      </NavbarLabel>
                    </NavigationMenuTrigger>
                    <NavigationMenuContent>
                      <div className="w-56 p-2">
                        <NavigationMenuLink
                          href="#overview"
                          onClick={(event) => event.preventDefault()}
                        >
                          Overview
                        </NavigationMenuLink>
                      </div>
                    </NavigationMenuContent>
                  </NavigationMenuItem>
                  <NavigationMenuItem>
                    <NavigationMenuLink
                      data-testid="stock-link"
                      href="#docs"
                      onClick={(event) => event.preventDefault()}
                    >
                      <FolderKanbanIcon
                        data-testid="link-leading-icon"
                        aria-hidden="true"
                      />
                      <NavbarLabel data-testid="link-label">Docs</NavbarLabel>
                    </NavigationMenuLink>
                  </NavigationMenuItem>
                </NavigationMenuList>
              </NavigationMenu>
            </NavbarContent>
          </Navbar>
          <NavbarInset>
            <main className="p-8">
              <h1>Direct Stock NavigationMenu Composition</h1>
            </main>
          </NavbarInset>
        </NavbarLayout>
      </NavbarProvider>
    )

    const { rerender } = await render(renderStockMenu("icon-label", "banner"))
    await nextFrames(2)

    // 1. landmark="banner" -> <header> + single <nav>, zero nested <nav>
    expect(document.querySelectorAll("nav")).toHaveLength(1)
    expect(page.getByTestId("stock-menu-navbar").element().tagName).toBe(
      "HEADER",
    )

    // icon-label: both leading icon and label visible
    expect(
      getComputedStyle(
        page.getByTestId("trigger-leading-icon").element() as SVGElement,
      ).display,
    ).not.toBe("none")
    expect(
      page.getByTestId("trigger-label").element().getBoundingClientRect().width,
    ).toBeGreaterThan(20)

    // stacked: compact 12px text-xs label
    await rerender(renderStockMenu("stacked", "banner"))
    await nextFrames(2)
    expect(
      parsePx(
        getComputedStyle(
          page.getByTestId("link-label").element() as HTMLElement,
        ).fontSize,
      ),
    ).toBe(12)

    // icon: leading icon visible, NavbarLabel visually sr-only (1x1px), accessible names preserved
    await rerender(renderStockMenu("icon", "banner"))
    await nextFrames(2)
    expect(
      getComputedStyle(
        page.getByTestId("link-leading-icon").element() as SVGElement,
      ).display,
    ).not.toBe("none")
    expect(
      page.getByTestId("link-label").element().getBoundingClientRect().width,
    ).toBeLessThanOrEqual(2)
    await expect
      .element(page.getByRole("button", { name: /Platform/i }))
      .toBeVisible()
    await expect.element(page.getByRole("link", { name: "Docs" })).toBeVisible()

    // label + landmark="navigation": leading icon hidden, NavbarLabel visible, trailing chevron stays visible
    await rerender(renderStockMenu("label", "navigation"))
    await nextFrames(2)
    expect(document.querySelectorAll("nav")).toHaveLength(1)
    expect(page.getByTestId("stock-menu-navbar").element().tagName).toBe("NAV")
    expect(page.getByTestId("stock-nav-menu").element().tagName).toBe("DIV")

    const liveTriggerEl = page
      .getByTestId("stock-trigger")
      .element() as HTMLElement
    const liveTriggerLeadingSvg = page
      .getByTestId("trigger-leading-icon")
      .element() as SVGElement
    const liveTriggerChevronSvg = liveTriggerEl.querySelectorAll(
      "svg",
    )[1] as SVGElement
    const liveLinkLeadingSvg = page
      .getByTestId("link-leading-icon")
      .element() as SVGElement
    const liveTriggerLabel = page
      .getByTestId("trigger-label")
      .element() as HTMLElement

    expect(getComputedStyle(liveTriggerLeadingSvg).display).toBe("none")
    expect(getComputedStyle(liveLinkLeadingSvg).display).toBe("none")
    expect(getComputedStyle(liveTriggerChevronSvg).display).not.toBe("none")
    expect(liveTriggerLabel.getBoundingClientRect().width).toBeGreaterThan(20)

    await page.getByTestId("stock-trigger").click()
    await expect
      .element(page.getByRole("link", { name: "Overview" }))
      .toBeVisible()
    await waitForTransitionsSettled()

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])
  })

  it("proves Scenario 12: desktop Sidebar (md+) with mobile bottom Navbar (md:hidden) and single <main>", async () => {
    await page.viewport(1280, 800)
    await nextFrames(2)

    await render(
      <SidebarProvider>
        <Sidebar>
          <nav aria-label="Workspace sidebar" className="flex h-full flex-col">
            <SidebarHeader>
              <div className="flex items-center gap-2 px-2 py-1 text-sm font-semibold">
                <LayersIcon className="size-4" aria-hidden="true" />
                <span>Acme Studio</span>
              </div>
            </SidebarHeader>
            <SidebarContent>
              <SidebarGroup>
                <SidebarGroupLabel>Platform</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton isActive>
                        <HomeIcon aria-hidden="true" />
                        <span>Home</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                      <SidebarMenuButton>
                        <FolderKanbanIcon aria-hidden="true" />
                        <span>Projects</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            </SidebarContent>
          </nav>
        </Sidebar>

        <SidebarInset>
          <NavbarProvider
            edge="bottom"
            preset="floating-pill"
            landmark="navigation"
          >
            <Navbar
              data-testid="mobile-bottom-navbar"
              aria-label="Mobile destinations"
              className="md:hidden"
            >
              <NavbarContent>
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink
                        href="#home"
                        active
                        onClick={(event) => event.preventDefault()}
                      >
                        <HomeIcon aria-hidden="true" />
                        <NavbarLabel>Home</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                    <NavbarItem>
                      <NavbarLink
                        href="#projects"
                        onClick={(event) => event.preventDefault()}
                      >
                        <FolderKanbanIcon aria-hidden="true" />
                        <NavbarLabel>Projects</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                    <NavbarItem>
                      <NavbarLink
                        href="#inbox"
                        onClick={(event) => event.preventDefault()}
                      >
                        <BellIcon aria-hidden="true" />
                        <NavbarLabel>Inbox</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
            <NavbarInset data-testid="inner-navbar-inset" className="p-6">
              <h1>Dashboard Overview</h1>
              <p>Single main landmark owned by SidebarInset.</p>
            </NavbarInset>
          </NavbarProvider>
        </SidebarInset>
      </SidebarProvider>,
    )

    await nextFrames(3)

    // Single <main> landmark across the entire shell (`SidebarInset` is <main>, `NavbarInset` is <div>)
    expect(document.querySelectorAll("main")).toHaveLength(1)
    expect(page.getByTestId("inner-navbar-inset").element().tagName).toBe("DIV")

    const mobileNavbarEl = page
      .getByTestId("mobile-bottom-navbar")
      .element() as HTMLElement

    // At 768px exact md boundary: desktop Sidebar visible (`z-10`), mobile bottom Navbar hidden (`md:hidden`)
    await page.viewport(768, 800)
    await nextFrames(3)
    await expect
      .poll(() => document.querySelector('[data-slot="sidebar-container"]'))
      .not.toBeNull()

    const desktopSidebarContainer = document.querySelector<HTMLElement>(
      '[data-slot="sidebar-container"]',
    )!
    expect(getComputedStyle(desktopSidebarContainer).display).toBe("flex")
    expect(getComputedStyle(desktopSidebarContainer).zIndex).toBe("10")
    expect(getComputedStyle(mobileNavbarEl).display).toBe("none")

    const desktopAxe = await runAxe(document.body)
    expect(desktopAxe.violations).toEqual([])

    // At 767px (1px below md): desktop Sidebar container unmounted, mobile bottom Navbar visible (`z-40`)
    await page.viewport(767, 800)
    await nextFrames(3)
    await expect
      .poll(() => document.querySelector('[data-slot="sidebar-container"]'))
      .toBeNull()
    expect(getComputedStyle(mobileNavbarEl).display).not.toBe("none")
    expect(getComputedStyle(mobileNavbarEl).zIndex).toBe("40")

    const mobileAxe = await runAxe(document.body)
    expect(mobileAxe.violations).toEqual([])
  })

  it("proves Scenario 13: mobile bottom Navbar 'More' item opening Sidebar Sheet (z-50 > z-40)", async () => {
    await page.viewport(390, 844)
    await nextFrames(2)

    function MobileMoreShell() {
      const { openMobile, setOpenMobile } = useSidebar()

      return (
        <SidebarInset>
          <NavbarProvider
            edge="bottom"
            preset="floating-pill"
            behavior="retractable"
            retract={{
              threshold: 24,
              revealAtTop: 12,
              hideDelta: 10,
              showDelta: 10,
              minVelocity: 0,
              showOnScrollUp: true,
            }}
            retractionLocked={openMobile}
            landmark="navigation"
          >
            <Navbar
              data-testid="more-bottom-navbar"
              aria-label="Primary"
              className="md:hidden"
            >
              <NavbarContent>
                <NavbarNav>
                  <NavbarList>
                    <NavbarItem>
                      <NavbarLink
                        href="#home"
                        active
                        onClick={(event) => event.preventDefault()}
                      >
                        <HomeIcon aria-hidden="true" />
                        <NavbarLabel>Home</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                    <NavbarItem>
                      <NavbarLink
                        href="#explore"
                        onClick={(event) => event.preventDefault()}
                      >
                        <CompassIcon aria-hidden="true" />
                        <NavbarLabel>Explore</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                    <NavbarItem>
                      <NavbarLink
                        href="#projects"
                        onClick={(event) => event.preventDefault()}
                      >
                        <FolderKanbanIcon aria-hidden="true" />
                        <NavbarLabel>Projects</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                    <NavbarItem>
                      <NavbarLink
                        href="#inbox"
                        onClick={(event) => event.preventDefault()}
                      >
                        <BellIcon aria-hidden="true" />
                        <NavbarLabel>Inbox</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                    <NavbarItem>
                      <NavbarLink
                        data-testid="more-sidebar-item"
                        render={<button type="button" />}
                        onClick={() => setOpenMobile(true)}
                      >
                        <MoreHorizontalIcon aria-hidden="true" />
                        <NavbarLabel>More</NavbarLabel>
                      </NavbarLink>
                    </NavbarItem>
                  </NavbarList>
                </NavbarNav>
              </NavbarContent>
            </Navbar>
            <NavbarInset style={{ height: 2200 }} className="p-6">
              <h1>Mobile More Drawer Shell</h1>
              <p>Tap More to open the full stock Sidebar Sheet.</p>
              <button type="button" data-testid="more-outside-neutral">
                Content Action
              </button>
            </NavbarInset>
          </NavbarProvider>
        </SidebarInset>
      )
    }

    await render(
      <SidebarProvider>
        <Sidebar>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>All Workspace Tools</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <SidebarMenuItem>
                    <SidebarMenuButton>
                      <SettingsIcon aria-hidden="true" />
                      <span>Workspace Settings</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
        <MobileMoreShell />
      </SidebarProvider>,
    )

    await nextFrames(3)

    const navbarEl = page
      .getByTestId("more-bottom-navbar")
      .element() as HTMLElement
    expect(navbarEl.hasAttribute("data-locked")).toBe(false)

    // Activate 5th "More" item -> opens stock Sidebar Sheet (`z-50 > z-40`) and locks Navbar retraction
    await page.getByTestId("more-sidebar-item").click()
    await expect.element(page.getByText("Workspace Settings")).toBeVisible()
    await waitForTransitionsSettled()

    const mobileSidebarSheet = document.querySelector<HTMLElement>(
      '[data-slot="sidebar"][data-mobile="true"]',
    )
    expect(mobileSidebarSheet).not.toBeNull()

    const sheetZIndex = Number(getComputedStyle(mobileSidebarSheet!).zIndex)
    const navbarZIndex = Number(getComputedStyle(navbarEl).zIndex)
    expect(sheetZIndex).toBe(50)
    expect(navbarZIndex).toBe(40)
    expect(sheetZIndex).toBeGreaterThan(navbarZIndex)

    expect(navbarEl.hasAttribute("data-locked")).toBe(true)

    // Attempt programmatic scroll while Sheet is open -> Navbar remains locked & un-retracted
    await scrollWindowTo(240, 3)
    expect(navbarEl.hasAttribute("data-retracted")).toBe(false)

    const openAxe = await runAxe(document.body)
    expect(openAxe.violations).toEqual([])

    // Close stock Sidebar Sheet via Escape -> moving focus out of restored trigger unlocks retraction
    await userEvent.keyboard("{Escape}")
    await waitForNoEndingOverlays()
    await expect
      .poll(() =>
        document.querySelector('[data-slot="sidebar"][data-mobile="true"]'),
      )
      .toBeNull()
    await page.getByTestId("more-outside-neutral").click()
    await expect.poll(() => navbarEl.hasAttribute("data-locked")).toBe(false)

    await scrollWindowTo(380, 4)
    await expect.poll(() => navbarEl.hasAttribute("data-retracted")).toBe(true)
  })

  it("proves Scenario 14: desktop SidebarTrigger paired with mobile handle-wired NavbarTrigger", async () => {
    await emulateFineDesktop(1280, 800)

    function TriggerCoexistenceApp() {
      const mobileNavHandle = useMemo(() => createNavbarHandle(), [])

      return (
        <SidebarProvider defaultOpen={true}>
          <Sidebar>
            <nav
              aria-label="Workspace sidebar"
              className="flex h-full flex-col"
            >
              <SidebarContent>
                <SidebarGroup>
                  <SidebarGroupLabel>Navigation</SidebarGroupLabel>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      <SidebarMenuItem>
                        <SidebarMenuButton isActive>
                          <HomeIcon aria-hidden="true" />
                          <span>Overview</span>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    </SidebarMenu>
                  </SidebarGroupContent>
                </SidebarGroup>
              </SidebarContent>
            </nav>
          </Sidebar>

          <SidebarInset>
            <header className="flex h-12 items-center justify-between border-b border-border px-4">
              <div className="flex items-center gap-2">
                <SidebarTrigger
                  data-testid="desktop-sidebar-trigger"
                  className="hidden md:inline-flex"
                />
                <NavbarTrigger
                  data-testid="mobile-navbar-trigger"
                  handle={mobileNavHandle}
                  className="md:hidden"
                  render={<Button variant="outline" size="sm" />}
                >
                  <PanelBottomIcon
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  Menu
                </NavbarTrigger>
                <span className="text-sm font-semibold">Workspace</span>
              </div>
            </header>

            <NavbarProvider
              edge="bottom"
              preset="floating-pill"
              behavior="toggleable"
              defaultOpen={false}
              handle={mobileNavHandle}
              landmark="navigation"
            >
              <Navbar
                data-testid="mobile-toggleable-navbar"
                aria-label="Mobile dock"
                className="md:hidden"
              >
                <NavbarContent data-testid="mobile-toggleable-content">
                  <NavbarNav>
                    <NavbarList>
                      <NavbarItem>
                        <NavbarLink
                          href="#overview"
                          active
                          onClick={(event) => event.preventDefault()}
                        >
                          <HomeIcon aria-hidden="true" />
                          <NavbarLabel>Overview</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                      <NavbarItem>
                        <NavbarLink
                          href="#projects"
                          onClick={(event) => event.preventDefault()}
                        >
                          <FolderKanbanIcon aria-hidden="true" />
                          <NavbarLabel>Projects</NavbarLabel>
                        </NavbarLink>
                      </NavbarItem>
                    </NavbarList>
                  </NavbarNav>
                  <NavbarActions>
                    <NavbarClose
                      data-testid="mobile-toggleable-close"
                      aria-label="Close dock"
                    >
                      <XIcon aria-hidden="true" />
                    </NavbarClose>
                  </NavbarActions>
                </NavbarContent>
              </Navbar>
              <NavbarInset className="p-6">
                <h1>Trigger Coexistence Shell</h1>
              </NavbarInset>
            </NavbarProvider>
          </SidebarInset>
        </SidebarProvider>
      )
    }

    await render(<TriggerCoexistenceApp />)
    await nextFrames(3)

    const sidebarTriggerEl = page
      .getByTestId("desktop-sidebar-trigger")
      .element() as HTMLElement
    const navbarTriggerEl = page
      .getByTestId("mobile-navbar-trigger")
      .element() as HTMLElement
    const mobileBarEl = page
      .getByTestId("mobile-toggleable-navbar")
      .element() as HTMLElement
    const mobileContentEl = page
      .getByTestId("mobile-toggleable-content")
      .element() as HTMLElement

    // Desktop (`1280x800`): SidebarTrigger visible, handle-wired NavbarTrigger stays mounted in DOM with `md:hidden`
    expect(getComputedStyle(sidebarTriggerEl).display).not.toBe("none")
    expect(getComputedStyle(navbarTriggerEl).display).toBe("none")
    expect(navbarTriggerEl.hasAttribute("data-toggleable")).toBe(true)

    // Stock Sidebar `Cmd/Ctrl+B` shortcut toggles desktop Sidebar without opening Navbar
    const sidebarRoot = document.querySelector<HTMLElement>(
      '[data-slot="sidebar"][data-state]',
    )!
    expect(sidebarRoot.getAttribute("data-state")).toBe("expanded")

    const shortcutSeq =
      server.platform === "darwin" ? "{Meta>}b{/Meta}" : "{Control>}b{/Control}"
    await userEvent.keyboard(shortcutSeq)
    await expect
      .poll(() => sidebarRoot.getAttribute("data-state"))
      .toBe("collapsed")
    expect(mobileBarEl.hasAttribute("data-closed")).toBe(true)

    const desktopAxe = await runAxe(document.body)
    expect(desktopAxe.violations).toEqual([])

    // Mobile (`390x844`): SidebarTrigger hidden, NavbarTrigger visible & controls bottom toggleable Navbar
    await page.viewport(390, 844)
    await nextFrames(3)

    expect(getComputedStyle(sidebarTriggerEl).display).toBe("none")
    expect(getComputedStyle(navbarTriggerEl).display).not.toBe("none")
    expect(mobileBarEl.hasAttribute("inert")).toBe(true)
    expect(mobileContentEl.hidden).toBe(true)

    await page.getByTestId("mobile-navbar-trigger").click()
    await waitForTransitionsSettled()

    expect(mobileBarEl.hasAttribute("data-open")).toBe(true)
    expect(mobileBarEl.hasAttribute("inert")).toBe(false)
    expect(mobileContentEl.hidden).toBe(false)
    expect(navbarTriggerEl.getAttribute("aria-expanded")).toBe("true")

    const mobileOpenAxe = await runAxe(document.body)
    expect(mobileOpenAxe.violations).toEqual([])

    await userEvent.keyboard("{Escape}")
    await expect.poll(() => mobileBarEl.hasAttribute("data-closed")).toBe(true)
    expect(mobileBarEl.hasAttribute("inert")).toBe(true)
  })

  it("renders NavbarDemo interactively across all 5 views with zero axe-core violations", async () => {
    await emulateFineDesktop(1280, 800)

    await render(
      <main className="p-6">
        <h1>Navbar Demo Gallery</h1>
        <NavbarDemo />
      </main>,
    )
    await nextFrames(2)

    const viewLabels = [
      "Top Bars",
      "Bottom Pills",
      "On-Demand & Lateral",
      "Navigation Rails",
      "Dual Bars & Handle",
    ] as const

    for (const label of viewLabels) {
      await page.getByRole("button", { name: label }).click()
      await waitForTransitionsSettled()

      const axeResults = await runAxe(document.body)
      expect(axeResults.violations).toEqual([])
    }

    await page.viewport(390, 844)
    await nextFrames(3)
    await page.getByRole("button", { name: "Bottom Pills" }).click()
    await waitForTransitionsSettled()

    const mobileAxeResults = await runAxe(document.body)
    expect(mobileAxeResults.violations).toEqual([])
  })

  it("avoids nested top-level banner violations in standalone NavbarDemo previews", async () => {
    await emulateFineDesktop(1280, 800)

    for (const scenario of [1, 2, 11] as const) {
      const view = await render(<NavbarDemo defaultScenario={scenario} />)
      await waitForTransitionsSettled()

      const axeResults = await runAxe(document.body, {
        runOnly: {
          type: "rule",
          values: [
            "landmark-banner-is-top-level",
            "landmark-no-duplicate-banner",
            "landmark-unique",
          ],
        },
      })
      expect(axeResults.violations).toEqual([])
      await view.unmount()
    }
  })

  it("retracts NavbarDemo Scenario 7 lateral overlay pill on scroll and reveals it at the projects Scroll Landmark", async () => {
    await emulateFineDesktop(1280, 800)

    await render(
      <main className="p-6">
        <h1>Navbar Scenario 7</h1>
        <NavbarDemo defaultScenario={7} />
      </main>,
    )
    await nextFrames(3)

    const scrollRegion = page
      .getByRole("region", { name: "Navbar scroll preview" })
      .element() as HTMLElement
    const navEl = document.querySelector<HTMLElement>('[data-slot="navbar"]')!
    expect(navEl.getAttribute("data-edge")).toBe("right")
    expect(navEl.hasAttribute("data-retracted")).toBe(false)

    // 1. Scroll down past retractable threshold (~140px) before passing `projects` landmark -> retracts!
    await scrollElementTo(scrollRegion, 80, 3)
    await scrollElementTo(scrollRegion, 160, 4)
    await expect.poll(() => navEl.hasAttribute("data-retracted")).toBe(true)

    // 2. Scroll further past the `projects` Scroll Landmark -> visibility landmark mapping reveals the pill!
    await scrollElementTo(scrollRegion, scrollRegion.scrollHeight, 6)
    await expect
      .poll(() => navEl.getAttribute("data-visibility"))
      .toBe("visible")
    expect(navEl.hasAttribute("data-retracted")).toBe(false)
    expect(navEl.hasAttribute("inert")).toBe(false)
  })
})
