import { StrictMode, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { NavListDemo } from "../../../registry/shadcn/examples/navigation/nav-list-demo"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  NavLink,
  NavList,
  NavSection,
  useNavListSession,
} from "@/components/ui/shadcn-extended/nav-list"
import {
  NavigationMenu,
  NavigationMenuList,
} from "@/components/ui/navigation-menu"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { useDrilldown } from "@/hooks/use-drilldown"
import { runAxe } from "../../setup/axe"

function SharedNavTree({
  activeHref,
  onSelect,
}: {
  readonly activeHref: string
  readonly onSelect: (href: string) => void
}) {
  return (
    <>
      <NavSection
        value="products"
        title="Products"
        description="Analytics and SDKs"
      >
        <NavLink
          href="#analytics"
          active={activeHref === "#analytics"}
          onClick={() => onSelect("#analytics")}
        >
          Analytics
        </NavLink>
        <NavSection value="sdks" title="Developer SDKs">
          <NavLink
            href="#react-sdk"
            active={activeHref === "#react-sdk"}
            onClick={() => onSelect("#react-sdk")}
          >
            React SDK
          </NavLink>
          <NavLink
            href="#cli-tools"
            active={activeHref === "#cli-tools"}
            onClick={() => onSelect("#cli-tools")}
          >
            CLI Tools
          </NavLink>
        </NavSection>
      </NavSection>
      <NavLink
        href="#pricing"
        active={activeHref === "#pricing"}
        onClick={() => onSelect("#pricing")}
      >
        Pricing
      </NavLink>
    </>
  )
}

afterEach(async () => {
  window.location.hash = ""
  document.documentElement.dir = "ltr"
  await page.viewport(1280, 900)
})

describe("NavList browser contracts", () => {
  it("renders the same subtree inside stock NavigationMenu on desktop with section popup and active links", async () => {
    await page.viewport(1280, 900)

    function DesktopHarness() {
      const [activeHref, setActiveHref] = useState("#pricing")
      return (
        <main className="p-4">
          <NavigationMenu aria-label="Desktop primary nav">
            <NavigationMenuList>
              <SharedNavTree activeHref={activeHref} onSelect={setActiveHref} />
            </NavigationMenuList>
          </NavigationMenu>
        </main>
      )
    }

    const view = await render(
      <StrictMode>
        <DesktopHarness />
      </StrictMode>,
    )

    const pricingLink = page.getByRole("link", { name: "Pricing" })
    await expect.element(pricingLink).toBeVisible()
    await expect.element(pricingLink).toHaveAttribute("aria-current", "page")

    const productsTrigger = page.getByRole("button", { name: "Products" })
    await productsTrigger.click()

    const analyticsLink = page.getByRole("link", { name: "Analytics" })
    const reactSdkLink = page.getByRole("link", { name: "React SDK" })
    await expect.element(analyticsLink).toBeVisible()
    await expect.element(reactSdkLink).toBeVisible()

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    await reactSdkLink.click()
    // Re-open Products to verify active state moved to React SDK
    await productsTrigger.click()
    await expect
      .element(page.getByRole("link", { name: "React SDK" }))
      .toHaveAttribute("aria-current", "page")
    await expect
      .element(page.getByRole("link", { name: "Pricing" }))
      .not.toHaveAttribute("aria-current", "page")

    await view.unmount()
  })

  it("renders accordion mode inside stock Drawer and Sheet, nests sections cleanly, and honors onNavigate/closeOnClick/defaultPrevented", async () => {
    await page.viewport(390, 844)
    const onDrawerNavigate = vi.fn()
    const onSheetNavigate = vi.fn()

    function AccordionOverlayHarness() {
      const [drawerOpen, setDrawerOpen] = useState(false)
      const [sheetOpen, setSheetOpen] = useState(false)
      const [activeHref, setActiveHref] = useState("#analytics")

      return (
        <main className="flex gap-2 p-4">
          <Drawer open={drawerOpen} onOpenChange={setDrawerOpen}>
            <DrawerTrigger render={<Button variant="outline" />}>
              Open Accordion Drawer
            </DrawerTrigger>
            <DrawerContent>
              <DrawerHeader>
                <DrawerTitle>Drawer Navigation</DrawerTitle>
                <DrawerDescription>Accordion drawer nav</DrawerDescription>
              </DrawerHeader>
              <div className="p-4">
                <NavList
                  mode="accordion"
                  onNavigate={() => {
                    onDrawerNavigate()
                    setDrawerOpen(false)
                  }}
                >
                  <SharedNavTree
                    activeHref={activeHref}
                    onSelect={setActiveHref}
                  />
                  <NavLink href="#stay-open" closeOnClick={false}>
                    Stay Open Link
                  </NavLink>
                  <NavLink
                    href="#vetoed"
                    onClick={(event) => event.preventDefault()}
                  >
                    Vetoed Link
                  </NavLink>
                </NavList>
              </div>
            </DrawerContent>
          </Drawer>

          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger render={<Button variant="outline" />}>
              Open Accordion Sheet
            </SheetTrigger>
            <SheetContent side="right">
              <SheetHeader>
                <SheetTitle>Sheet Navigation</SheetTitle>
                <SheetDescription>Accordion sheet nav</SheetDescription>
              </SheetHeader>
              <div className="px-4">
                <NavList
                  mode="accordion"
                  onNavigate={() => {
                    onSheetNavigate()
                    setSheetOpen(false)
                  }}
                >
                  <SharedNavTree
                    activeHref={activeHref}
                    onSelect={setActiveHref}
                  />
                </NavList>
              </div>
            </SheetContent>
          </Sheet>
        </main>
      )
    }

    const view = await render(
      <StrictMode>
        <AccordionOverlayHarness />
      </StrictMode>,
    )

    // 1. Drawer accordion
    await page.getByRole("button", { name: "Open Accordion Drawer" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Drawer Navigation" }))
      .toBeVisible()

    // Expand Products and nested Developer SDKs without collapsing Products
    await page.getByRole("button", { name: "Products" }).click()
    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()
    await page.getByRole("button", { name: "Developer SDKs" }).click()
    await expect
      .element(page.getByRole("link", { name: "React SDK" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()

    // closeOnClick={false} and defaultPrevented skip onNavigate
    await page.getByRole("link", { name: "Stay Open Link" }).click()
    await page.getByRole("link", { name: "Vetoed Link" }).click()
    expect(onDrawerNavigate).not.toHaveBeenCalled()
    await expect
      .element(page.getByRole("dialog", { name: "Drawer Navigation" }))
      .toBeVisible()

    const drawerAxe = await runAxe(document.body)
    expect(drawerAxe.violations).toEqual([])

    // Clicking normal link calls onNavigate and closes Drawer
    await page.getByRole("link", { name: "React SDK" }).click()
    expect(onDrawerNavigate).toHaveBeenCalledTimes(1)
    await expect
      .element(page.getByRole("dialog", { name: "Drawer Navigation" }))
      .not.toBeInTheDocument()

    // 2. Sheet accordion
    await page.getByRole("button", { name: "Open Accordion Sheet" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Sheet Navigation" }))
      .toBeVisible()
    await page.getByRole("button", { name: "Products" }).click()
    await page.getByRole("link", { name: "Analytics" }).click()
    expect(onSheetNavigate).toHaveBeenCalledTimes(1)
    await expect
      .element(page.getByRole("dialog", { name: "Sheet Navigation" }))
      .not.toBeInTheDocument()

    await view.unmount()
  })

  it("renders drilldown mode inside stock Drawer, Sheet, and Dialog with recursive depth-2 push, Escape pop, focus restore, and onNavigate", async () => {
    await page.viewport(1024, 768)

    for (const surface of ["drawer", "sheet", "dialog"] as const) {
      const onNavigate = vi.fn()

      function DrilldownSurfaceHarness() {
        const [open, setOpen] = useState(false)
        const [activeHref, setActiveHref] = useState("#analytics")
        const drilldown = useDrilldown({ defaultView: "root" })
        const bound = drilldown.bindOverlay({ open, onOpenChange: setOpen })

        const navBody = (
          <NavList
            mode="drilldown"
            drilldown={drilldown}
            onNavigate={() => {
              onNavigate()
              setOpen(false)
            }}
          >
            <SharedNavTree activeHref={activeHref} onSelect={setActiveHref} />
          </NavList>
        )

        if (surface === "drawer") {
          return (
            <Drawer {...bound}>
              <DrawerTrigger render={<Button variant="outline" />}>
                Open Drilldown {surface}
              </DrawerTrigger>
              <DrawerContent>
                <DrawerHeader>
                  <DrawerTitle>Drilldown {surface}</DrawerTitle>
                  <DrawerDescription>Drilldown nav</DrawerDescription>
                </DrawerHeader>
                <div className="p-4">{navBody}</div>
              </DrawerContent>
            </Drawer>
          )
        }

        if (surface === "sheet") {
          return (
            <Sheet {...bound}>
              <SheetTrigger render={<Button variant="outline" />}>
                Open Drilldown {surface}
              </SheetTrigger>
              <SheetContent side="right">
                <SheetHeader>
                  <SheetTitle>Drilldown {surface}</SheetTitle>
                  <SheetDescription>Drilldown nav</SheetDescription>
                </SheetHeader>
                <div className="px-4">{navBody}</div>
              </SheetContent>
            </Sheet>
          )
        }

        return (
          <Dialog {...bound}>
            <DialogTrigger render={<Button variant="outline" />}>
              Open Drilldown {surface}
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Drilldown {surface}</DialogTitle>
                <DialogDescription>Drilldown nav</DialogDescription>
              </DialogHeader>
              {navBody}
            </DialogContent>
          </Dialog>
        )
      }

      const view = await render(
        <StrictMode>
          <DrilldownSurfaceHarness />
        </StrictMode>,
      )

      await page
        .getByRole("button", { name: `Open Drilldown ${surface}` })
        .click()
      const overlayDialog = page.getByRole("dialog", {
        name: `Drilldown ${surface}`,
      })
      await expect.element(overlayDialog).toBeVisible()

      // Root view shows Products trigger + Pricing link
      await expect
        .element(page.getByRole("link", { name: "Pricing" }))
        .toBeVisible()
      await page.getByRole("button", { name: "Products" }).click()

      // Depth 1: Analytics + Developer SDKs trigger; Pricing hidden
      await expect
        .element(page.getByRole("link", { name: "Analytics" }))
        .toBeVisible()
      await expect
        .element(page.getByRole("link", { name: "Pricing" }))
        .not.toBeInTheDocument()

      // Depth 2: push nested Developer SDKs section
      await page.getByRole("button", { name: "Developer SDKs" }).click()
      await expect
        .element(page.getByRole("link", { name: "React SDK" }))
        .toBeVisible()
      await expect
        .element(page.getByRole("link", { name: "CLI Tools" }))
        .toBeVisible()
      await expect
        .element(page.getByRole("button", { name: "Products" }))
        .toBeVisible()

      const axeResults = await runAxe(document.body)
      expect(axeResults.violations).toEqual([])

      // Escape at depth 2 pops to depth 1 WITHOUT closing the overlay
      await userEvent.keyboard("{Escape}")
      const sdksTrigger = page.getByRole("button", { name: "Developer SDKs" })
      await expect.element(sdksTrigger).toBeVisible()
      await expect.element(overlayDialog).toBeVisible()
      await expect
        .poll(() => document.activeElement)
        .toBe(sdksTrigger.element())

      // Escape at depth 1 pops to depth 0 WITHOUT closing the overlay
      await userEvent.keyboard("{Escape}")
      const productsTrigger = page.getByRole("button", { name: "Products" })
      await expect.element(productsTrigger).toBeVisible()
      await expect.element(overlayDialog).toBeVisible()
      await expect
        .poll(() => document.activeElement)
        .toBe(productsTrigger.element())

      // Navigate into Products and click Analytics -> calls onNavigate and closes overlay
      await productsTrigger.click()
      await page.getByRole("link", { name: "Analytics" }).click()
      expect(onNavigate).toHaveBeenCalledTimes(1)
      await expect.element(overlayDialog).not.toBeInTheDocument()

      await view.unmount()
    }
  })

  it("renders nested-drawer mode inside stock Drawer with stacked Base UI drawers and closes on link click", async () => {
    await page.viewport(390, 844)
    const onNavigate = vi.fn()

    function NestedDrawerHarness() {
      const [open, setOpen] = useState(false)
      const [activeHref, setActiveHref] = useState("#analytics")

      return (
        <Drawer open={open} onOpenChange={setOpen} showSwipeHandle>
          <DrawerTrigger render={<Button variant="outline" />}>
            Open Nested Nav
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Main Menu</DrawerTitle>
              <DrawerDescription>Nested drawer nav</DrawerDescription>
            </DrawerHeader>
            <div className="p-4">
              <NavList
                mode="nested-drawer"
                onNavigate={() => {
                  onNavigate()
                  setOpen(false)
                }}
              >
                <SharedNavTree
                  activeHref={activeHref}
                  onSelect={setActiveHref}
                />
              </NavList>
            </div>
          </DrawerContent>
        </Drawer>
      )
    }

    const view = await render(
      <StrictMode>
        <NestedDrawerHarness />
      </StrictMode>,
    )

    await page.getByRole("button", { name: "Open Nested Nav" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Main Menu" }))
      .toBeVisible()

    // Open depth-1 nested Drawer ("Products")
    await page.getByRole("button", { name: "Products" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Products" }))
      .toBeVisible()
    await expect
      .poll(
        () =>
          document.querySelectorAll('[data-slot="drawer-popup"]').length >= 2,
      )
      .toBe(true)
    expect(document.querySelector("[data-nested-drawer-open]")).not.toBeNull()

    // Open depth-2 nested Drawer ("Developer SDKs")
    await page.getByRole("button", { name: "Developer SDKs" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Developer SDKs" }))
      .toBeVisible()
    await expect
      .poll(
        () =>
          document.querySelectorAll('[data-slot="drawer-popup"]').length >= 3,
      )
      .toBe(true)

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    // Click CLI Tools -> calls onNavigate and closes entire stack
    await page.getByRole("link", { name: "CLI Tools" }).click()
    expect(onNavigate).toHaveBeenCalledTimes(1)
    await expect
      .element(page.getByRole("dialog", { name: "Main Menu" }))
      .not.toBeInTheDocument()

    await view.unmount()
  })

  it("swaps cleanly across Adaptive Drawer <-> desktop NavigationMenu and runs NavListDemo", async () => {
    await page.viewport(390, 844)

    function AdaptiveNavHarness() {
      const overlay = useAdaptiveOverlay({
        nativeSurface: "navigation-menu",
        responsive: { base: "drawer", md: "navigation-menu" },
      })
      const [activeHref, setActiveHref] = useState("#analytics")

      const items = (
        <SharedNavTree activeHref={activeHref} onSelect={setActiveHref} />
      )

      const nav = useNavListSession(overlay, items, {
        entry: "menu",
        mode: "drilldown",
      })
      return (
        <main className="p-4">
          <Adaptive
            overlay={overlay}
            base={
              <Drawer
                {...nav.root}
                swipeDirection={overlay.drawerSwipeDirection}
              >
                <DrawerTrigger
                  {...overlay.trigger}
                  render={<Button variant="outline" />}
                >
                  Open Adaptive Nav
                </DrawerTrigger>
                <DrawerContent {...nav.content}>
                  <DrawerHeader>
                    <DrawerTitle>Adaptive Nav</DrawerTitle>
                    <DrawerDescription>Mobile navigation</DrawerDescription>
                  </DrawerHeader>
                  <div className="p-4">
                    <NavList {...nav.list} />
                  </div>
                </DrawerContent>
              </Drawer>
            }
            md={
              nav.native && (
                <NavigationMenu
                  aria-label="Adaptive desktop navigation"
                  {...nav.native}
                >
                  <NavigationMenuList>{nav.nativeItems}</NavigationMenuList>
                </NavigationMenu>
              )
            }
          />
        </main>
      )
    }

    const view = await render(
      <StrictMode>
        <AdaptiveNavHarness />
      </StrictMode>,
    )

    // Base (390px): Drawer branch active, zero desktop NavigationMenu
    expect(document.querySelector('[data-slot="navigation-menu"]')).toBeNull()
    await page.getByRole("button", { name: "Open Adaptive Nav" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Nav" }))
      .toBeVisible()
    await page.getByRole("button", { name: "Products" }).click()
    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()

    // Widen to md (1024px): swaps to stock desktop NavigationMenu
    await page.viewport(1024, 768)
    await expect
      .poll(() => document.querySelector('[data-slot="navigation-menu"]'))
      .not.toBeNull()
    await expect
      .element(page.getByRole("button", { name: "Products" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("link", { name: "Pricing" }))
      .toBeVisible()

    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()

    await view.unmount()

    // Smoke-verify runnable NavListDemo at mobile and desktop viewports
    await page.viewport(390, 844)
    const demoView = await render(
      <main className="p-4">
        <NavListDemo />
      </main>,
    )
    await page.getByRole("button", { name: "Drilldown" }).click()
    await page.getByRole("button", { name: "Open menu" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Navigation" }))
      .toBeVisible()
    await page.getByRole("button", { name: "Products" }).click()
    await page.getByRole("link", { name: "Analytics" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Navigation" }))
      .not.toBeInTheDocument()

    await page.viewport(1024, 768)
    await expect
      .element(page.getByRole("button", { name: "Products" }))
      .toBeVisible()

    await demoView.unmount()
  })
})
