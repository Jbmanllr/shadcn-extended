import { useEffect, useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { ResponsiveNavigationMenuDemo } from "../../../registry/base/examples/navigation/responsive-navigation-menu-demo"
import { Button } from "@/components/ui/button"
import {
  ResponsiveNavigationMenu,
  ResponsiveNavigationMenuContent,
  ResponsiveNavigationMenuDescription,
  ResponsiveNavigationMenuDrilldown,
  ResponsiveNavigationMenuFooter,
  ResponsiveNavigationMenuHeader,
  ResponsiveNavigationMenuItem,
  ResponsiveNavigationMenuLink,
  ResponsiveNavigationMenuList,
  ResponsiveNavigationMenuMobileTrigger,
  ResponsiveNavigationMenuPanel,
  ResponsiveNavigationMenuPositioner,
  ResponsiveNavigationMenuTitle,
  ResponsiveNavigationMenuTrigger,
} from "@/components/ui/responsive-navigation-menu"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { runAxe } from "../../setup/axe"
import {
  dispatchVerticalSwipeDismiss,
  nextFrames,
} from "../../setup/browser-helpers"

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

describe("ResponsiveNavigationMenu in Chromium", () => {
  it("isolates NavigationMenu primitives, preserves explicit value across Drawer/Sheet, resets open on widen, and restores finalFocus", async () => {
    await page.viewport(375, 812)

    const view = await render(
      <main>
        <ResponsiveNavigationMenu responsive={THREE_WAY}>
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
      </main>,
    )

    // Drawer Surface at 375px: zero NavigationMenuPrimitive.* mounted
    expect(document.querySelector('[data-slot="navigation-menu"]')).toBeNull()
    expect(
      document.querySelector('[data-slot="navigation-menu-list"]'),
    ).toBeNull()
    expect(
      document.querySelector('[data-slot="navigation-menu-viewport"]'),
    ).toBeNull()

    const mobileTrigger = page.getByRole("button", { name: "Open Nav" })
    await expect.element(mobileTrigger).toBeVisible()
    await mobileTrigger.click()

    // Drop-in auto-mounts accessible Drawer dialog with default aria-label="Navigation"
    const drawerDialog = page.getByRole("dialog", { name: "Navigation" })
    await expect.element(drawerDialog).toBeVisible()
    expect(document.querySelector('[data-slot="drawer-popup"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="navigation-menu"]')).toBeNull()

    // Expand explicit value="products" in Accordion
    const productsTrigger = page.getByRole("button", { name: "Products" })
    await productsTrigger.click()
    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()

    // Live swap Drawer -> Sheet (640px): open stays true AND explicit value="products" preserved
    await page.viewport(640, 812)
    await expect
      .poll(() => document.querySelector('[data-slot="sheet-content"]'))
      .not.toBeNull()
    expect(document.querySelector('[data-slot="drawer-popup"]')).toBeNull()
    expect(document.querySelector('[data-slot="navigation-menu"]')).toBeNull()
    await expect
      .element(page.getByRole("link", { name: "Analytics" }))
      .toBeVisible()

    // Closing Sheet after live swap restores finalFocus to MobileTrigger
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="sheet-content"]'))
      .toBeNull()
    await expect
      .poll(() => document.activeElement)
      .toBe(mobileTrigger.element())

    // Re-open on Sheet, widen to navigation-menu (1024px), then narrow back to Drawer (375px): no ghost-reopen
    await mobileTrigger.click()
    await expect
      .poll(() => document.querySelector('[data-slot="sheet-content"]'))
      .not.toBeNull()

    await page.viewport(1024, 768)
    await expect
      .poll(() => document.querySelector('[data-slot="navigation-menu"]'))
      .not.toBeNull()
    expect(
      document.querySelector(
        '[data-slot="responsive-navigation-menu-mobile-trigger"]',
      ),
    ).toBeNull()
    expect(document.querySelector('[data-slot="sheet-content"]')).toBeNull()

    // Narrow back to Drawer: uncontrolled open was reset during render -> stays closed!
    await page.viewport(375, 812)
    await expect.element(mobileTrigger).toBeVisible()
    await nextFrames(4)
    expect(document.querySelector('[data-slot="drawer-popup"]')).toBeNull()

    await view.unmount()

    // Nested ResponsiveNavigationMenu on Native Surface renders inline Viewport and shares closeAll()
    await page.viewport(1024, 768)
    const nestedNativeView = await render(
      <main>
        <ResponsiveNavigationMenu responsive={THREE_WAY}>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="platform">
              <ResponsiveNavigationMenuTrigger>
                Platform
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenu aria-label="Sub platform">
                  <ResponsiveNavigationMenuList>
                    <ResponsiveNavigationMenuItem value="sdks">
                      <ResponsiveNavigationMenuTrigger>
                        SDKs
                      </ResponsiveNavigationMenuTrigger>
                      <ResponsiveNavigationMenuContent>
                        <ResponsiveNavigationMenuLink
                          data-testid="native-level2-link"
                          href="#sdk-ts"
                        >
                          TypeScript SDK
                        </ResponsiveNavigationMenuLink>
                      </ResponsiveNavigationMenuContent>
                    </ResponsiveNavigationMenuItem>
                  </ResponsiveNavigationMenuList>
                </ResponsiveNavigationMenu>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
      </main>,
    )

    await page.getByRole("button", { name: "Platform" }).click()
    await expect
      .element(page.getByRole("button", { name: "SDKs" }))
      .toBeVisible()
    const nestedNavRoot = document.querySelector(
      '[data-slot="navigation-menu"][data-nested]',
    )
    expect(nestedNavRoot).not.toBeNull()
    expect(
      nestedNavRoot?.querySelector('[data-slot="navigation-menu-viewport"]'),
    ).not.toBeNull()

    await page.getByRole("button", { name: "SDKs" }).click()
    const nativeLevel2Link = page.getByTestId("native-level2-link")
    await expect.element(nativeLevel2Link).toBeVisible()
    await nativeLevel2Link.click()
    await expect.element(nativeLevel2Link).not.toBeInTheDocument()

    await nestedNativeView.unmount()
  })

  it("renders Accordion semantics, keyboard scalar value sync, disabled/link styles, zero 375px overflow, and Link closeOnClick lifecycle", async () => {
    await page.viewport(375, 812)

    const matchMediaSpy = vi.spyOn(window, "matchMedia")
    let blockNextValueChange = false
    const valueLog: Array<string | null> = []
    const navigatedLog: string[] = []

    function AccordionFixture() {
      const [section, setSection] = useState<string | null>(null)
      return (
        <main>
          <ResponsiveNavigationMenu
            responsive={THREE_WAY}
            value={section}
            onValueChange={(next, details) => {
              valueLog.push(next)
              if (blockNextValueChange) {
                details.cancel()
                return
              }
              setSection(next)
            }}
          >
            <ResponsiveNavigationMenuMobileTrigger
              render={<Button variant="outline" />}
            >
              Open Accordion Nav
            </ResponsiveNavigationMenuMobileTrigger>
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem value="products">
                <ResponsiveNavigationMenuTrigger>
                  Products
                </ResponsiveNavigationMenuTrigger>
                <ResponsiveNavigationMenuContent>
                  <div className="grid w-[560px] grid-cols-2 gap-3 p-2">
                    <ResponsiveNavigationMenuLink
                      data-testid="in-content-link"
                      href="#overview"
                      onClick={(event) => {
                        navigatedLog.push("overview")
                        if (event.shiftKey) {
                          event.preventDefault()
                        }
                      }}
                    >
                      Overview
                    </ResponsiveNavigationMenuLink>
                    <ResponsiveNavigationMenuLink
                      data-testid="stay-open-link"
                      href="#stay"
                      closeOnClick={false}
                      onClick={(event) => {
                        event.preventDefault()
                        navigatedLog.push("stay")
                      }}
                    >
                      Stay Open
                    </ResponsiveNavigationMenuLink>
                    <ResponsiveNavigationMenuLink
                      data-testid="prevented-link"
                      href="#prevented"
                      onClick={(event) => {
                        event.preventDefault()
                        navigatedLog.push("prevented")
                      }}
                    >
                      Prevented Link
                    </ResponsiveNavigationMenuLink>
                  </div>
                  <ResponsiveNavigationMenu
                    aria-label="Nested tools"
                    responsive={{ base: "drawer", lg: "navigation-menu" }}
                  >
                    <ResponsiveNavigationMenuList>
                      <ResponsiveNavigationMenuItem value="sdk">
                        <ResponsiveNavigationMenuTrigger>
                          SDKs
                        </ResponsiveNavigationMenuTrigger>
                        <ResponsiveNavigationMenuContent>
                          <ResponsiveNavigationMenuLink
                            data-testid="level2-link"
                            href="#react-sdk"
                            onClick={() => {
                              navigatedLog.push("react-sdk")
                            }}
                          >
                            React SDK
                          </ResponsiveNavigationMenuLink>
                        </ResponsiveNavigationMenuContent>
                      </ResponsiveNavigationMenuItem>
                    </ResponsiveNavigationMenuList>
                  </ResponsiveNavigationMenu>
                </ResponsiveNavigationMenuContent>
              </ResponsiveNavigationMenuItem>
              <ResponsiveNavigationMenuItem value="disabled-sec">
                <ResponsiveNavigationMenuTrigger disabled>
                  Enterprise
                </ResponsiveNavigationMenuTrigger>
                <ResponsiveNavigationMenuContent>
                  <p>Unavailable</p>
                </ResponsiveNavigationMenuContent>
              </ResponsiveNavigationMenuItem>
              <ResponsiveNavigationMenuItem>
                <ResponsiveNavigationMenuLink
                  data-testid="top-level-link"
                  href="#pricing"
                  active
                  onClick={() => {
                    navigatedLog.push("pricing")
                  }}
                >
                  Pricing
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenu>
          <output data-testid="active-section">{section ?? "none"}</output>
        </main>
      )
    }

    const view = await render(<AccordionFixture />)
    const matchMediaCallsAfterMount = matchMediaSpy.mock.calls.map(
      ([query]) => query,
    )

    const openBtn = page.getByRole("button", { name: "Open Accordion Nav" })
    await openBtn.click()

    const navEl = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"] nav',
    )
    expect(navEl).not.toBeNull()
    const rootUl = navEl?.querySelector<HTMLUListElement>("ul")
    expect(rootUl).not.toBeNull()
    expect(rootUl?.getAttribute("data-slot")).toBe("accordion")
    const rootLis = rootUl?.querySelectorAll(":scope > li")
    expect(rootLis?.length).toBe(3)

    // Top-level link enforces min-h-11 (>= 44px) and active -> aria-current="page" + data-active
    const topLink = page.getByTestId("top-level-link").element() as HTMLElement
    expect(topLink.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(topLink.getAttribute("aria-current")).toBe("page")
    expect(topLink.hasAttribute("data-active")).toBe(true)

    // Disabled AccordionTrigger carries data-disabled styling (pointer-events: none & opacity < 1)
    const disabledTrigger = page
      .getByRole("button", { name: "Enterprise" })
      .element() as HTMLElement
    expect(disabledTrigger.hasAttribute("disabled")).toBe(true)
    expect(disabledTrigger.hasAttribute("data-disabled")).toBe(true)
    expect(getComputedStyle(disabledTrigger).pointerEvents).toBe("none")
    expect(parseFloat(getComputedStyle(disabledTrigger).opacity)).toBeLessThan(
      1,
    )

    // Tab / Enter / Space keyboard model + details.cancel() veto
    const productsTrigger = page.getByRole("button", { name: "Products" })
    ;(productsTrigger.element() as HTMLElement).focus()

    // Veto first activation via details.cancel()
    blockNextValueChange = true
    await userEvent.keyboard("{Enter}")
    expect(valueLog).toEqual(["products"])
    await expect
      .element(page.getByTestId("active-section"))
      .toHaveTextContent("none")
    expect(productsTrigger.element().getAttribute("aria-expanded")).toBe(
      "false",
    )

    // Allow activation via Space
    blockNextValueChange = false
    await userEvent.keyboard(" ")
    await expect
      .element(page.getByTestId("active-section"))
      .toHaveTextContent("products")
    expect(productsTrigger.element().getAttribute("aria-expanded")).toBe("true")

    const inContentLink = page
      .getByTestId("in-content-link")
      .element() as HTMLElement
    await expect.element(page.getByTestId("in-content-link")).toBeVisible()

    // Now that "Products" is expanded and the nested ResponsiveNavigationMenu has mounted,
    // verify it inherited the parent Surface with zero extra lg (64rem) matchMedia queries.
    const allQueries = matchMediaSpy.mock.calls.map(([query]) => query)
    expect(allQueries.some((q) => q.includes("64rem"))).toBe(false)
    expect(allQueries.length).toBe(matchMediaCallsAfterMount.length)

    // [&_a]:no-underline neutralizes stock AccordionContent underline
    expect(getComputedStyle(inContentLink).textDecorationLine).not.toContain(
      "underline",
    )

    // Zero horizontal overflow at 375px even with w-[560px] child inside Content
    const drawerPopup = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )!
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      window.innerWidth,
    )
    expect(drawerPopup.scrollWidth).toBeLessThanOrEqual(
      drawerPopup.clientWidth + 1,
    )

    // closeOnClick={false} keeps Drawer open
    await page.getByTestId("stay-open-link").click()
    expect(navigatedLog).toContain("stay")
    expect(document.querySelector('[data-slot="drawer-popup"]')).not.toBeNull()

    // event.preventDefault() keeps Drawer open
    await page.getByTestId("prevented-link").click()
    expect(navigatedLog).toContain("prevented")
    expect(document.querySelector('[data-slot="drawer-popup"]')).not.toBeNull()

    // Cmd / Ctrl / middle-click keep Drawer open
    inContentLink.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        metaKey: true,
      }),
    )
    inContentLink.dispatchEvent(
      new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
        ctrlKey: true,
      }),
    )
    inContentLink.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true, button: 1 }),
    )
    await nextFrames(2)
    expect(document.querySelector('[data-slot="drawer-popup"]')).not.toBeNull()

    // Expand Level-2 nested Accordion and click Level-2 Link (default closeOnClick=true -> closeAll())
    const sdksTrigger = page.getByRole("button", { name: "SDKs" })
    await sdksTrigger.click()
    const level2Link = page.getByTestId("level2-link")
    await expect.element(level2Link).toBeVisible()

    await level2Link.click()
    expect(navigatedLog).toContain("react-sdk")
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    await expect.poll(() => document.activeElement).toBe(openBtn.element())

    await view.unmount()
  })

  it("supports Drilldown nested Drawer stacking, edge inheritance, single-level Back/Escape/swipe, and Level-2 closeAll", async () => {
    await page.viewport(375, 812)

    const view = await render(
      <main>
        <ResponsiveNavigationMenuDrilldown
          responsive={{
            base: { surface: "drawer", edge: "bottom" },
            md: "navigation-menu",
          }}
        >
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Drilldown Drawer
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="products">
              <ResponsiveNavigationMenuTrigger>
                Products
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenuLink href="#overview">
                  Overview
                </ResponsiveNavigationMenuLink>
                <ResponsiveNavigationMenuDrilldown>
                  <ResponsiveNavigationMenuList>
                    <ResponsiveNavigationMenuItem value="components">
                      <ResponsiveNavigationMenuTrigger>
                        Components
                      </ResponsiveNavigationMenuTrigger>
                      <ResponsiveNavigationMenuContent>
                        <ResponsiveNavigationMenuLink
                          data-testid="drill-level2-link"
                          href="#buttons"
                        >
                          Buttons
                        </ResponsiveNavigationMenuLink>
                      </ResponsiveNavigationMenuContent>
                    </ResponsiveNavigationMenuItem>
                  </ResponsiveNavigationMenuList>
                </ResponsiveNavigationMenuDrilldown>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenuDrilldown>
      </main>,
    )

    const rootTrigger = page.getByRole("button", {
      name: "Open Drilldown Drawer",
    })
    await rootTrigger.click()

    const productsTrigger = page.getByRole("button", { name: "Products" })
    await expect.element(productsTrigger).toBeVisible()

    // Open Level-1 nested Drawer
    await productsTrigger.click()
    const componentsTrigger = page.getByRole("button", { name: "Components" })
    await expect.element(componentsTrigger).toBeVisible()
    await nextFrames(4)

    let popups = Array.from(
      document.querySelectorAll<HTMLElement>('[data-slot="drawer-popup"]'),
    )
    expect(popups.length).toBe(2)
    expect(popups[0]!.hasAttribute("data-nested-drawer-open")).toBe(true)
    expect(popups[0]!.style.getPropertyValue("--nested-drawers").trim()).toBe(
      "1",
    )
    expect(
      getComputedStyle(popups[0]!).getPropertyValue("--stack-scale").trim(),
    ).not.toBe("")
    expect(popups[1]!.getAttribute("data-swipe-direction")).toBe("down")

    // Verify Back button in Level-1 header exposes >= 44px touch hit target via ::after expansion
    const backBtn1 = page.getByRole("button", { name: "Back" })
    const backBtn1El = backBtn1.element()
    expect(backBtn1El.getBoundingClientRect().height).toBeGreaterThanOrEqual(36)
    const backBtn1AfterStyle = getComputedStyle(backBtn1El, "::after")
    expect(parseFloat(backBtn1AfterStyle.height)).toBeGreaterThanOrEqual(44)
    expect(parseFloat(backBtn1AfterStyle.width)).toBeGreaterThanOrEqual(44)

    // Open Level-2 nested Drawer
    await componentsTrigger.click()
    const level2Link = page.getByTestId("drill-level2-link")
    await expect.element(level2Link).toBeVisible()
    await nextFrames(4)

    popups = Array.from(
      document.querySelectorAll<HTMLElement>('[data-slot="drawer-popup"]'),
    )
    expect(popups.length).toBe(3)
    expect(popups[0]!.style.getPropertyValue("--nested-drawers").trim()).toBe(
      "2",
    )
    expect(popups[1]!.style.getPropertyValue("--nested-drawers").trim()).toBe(
      "1",
    )
    expect(popups[2]!.getAttribute("data-swipe-direction")).toBe("down")

    // 1. Back button dismisses ONLY Level-2 and returns focus to Components trigger
    const backButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        '[data-navigation-menu-part="drilldown-header"] button[aria-label="Back"]',
      ),
    )
    const level2Back = backButtons[backButtons.length - 1]!
    level2Back.click()
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(2)
    await expect
      .poll(() => document.activeElement)
      .toBe(componentsTrigger.element())

    // 2. Escape dismisses ONLY Level-1 and returns focus to Products trigger
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(1)
    await expect
      .poll(() => document.activeElement)
      .toBe(productsTrigger.element())

    // 3. Swipe dismisses ONLY Level-1 while keeping Root Drawer open
    await productsTrigger.click()
    await expect.element(componentsTrigger).toBeVisible()
    await nextFrames(4)
    const level1Heading = page.getByRole("heading", { name: "Products" })
    await dispatchVerticalSwipeDismiss(level1Heading.element() as HTMLElement)
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(1)
    await expect
      .poll(() => document.activeElement)
      .toBe(productsTrigger.element())

    // 4. Level-2 Link closeAll() closes ALL Drawers, releases scroll lock, restores focus to MobileTrigger
    await productsTrigger.click()
    await expect.element(componentsTrigger).toBeVisible()
    await componentsTrigger.click()
    await expect.element(level2Link).toBeVisible()
    await level2Link.click()

    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(0)
    await expect
      .poll(() => getComputedStyle(document.body).overflow)
      .not.toBe("hidden")
    await expect
      .poll(() => getComputedStyle(document.documentElement).overflow)
      .not.toBe("hidden")
    await expect.poll(() => document.activeElement).toBe(rootTrigger.element())

    await view.unmount()

    // Verify non-default Edge Direction inheritance (left -> nested Drawer inherits swipeDirection="left")
    const leftEdgeView = await render(
      <main>
        <ResponsiveNavigationMenuDrilldown
          responsive={{
            base: { surface: "drawer", edge: "left" },
            md: "navigation-menu",
          }}
        >
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Left Drawer
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="sections">
              <ResponsiveNavigationMenuTrigger>
                Sections
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenuLink href="#item">
                  Section Item
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenuDrilldown>
      </main>,
    )

    await page.getByRole("button", { name: "Open Left Drawer" }).click()
    await page.getByRole("button", { name: "Sections" }).click()
    await expect
      .element(page.getByRole("link", { name: "Section Item" }))
      .toBeVisible()
    const leftPopups = Array.from(
      document.querySelectorAll<HTMLElement>('[data-slot="drawer-popup"]'),
    )
    expect(leftPopups.length).toBe(2)
    expect(leftPopups[0]!.getAttribute("data-swipe-direction")).toBe("left")
    expect(leftPopups[1]!.getAttribute("data-swipe-direction")).toBe("left")

    await leftEdgeView.unmount()
  })

  it("supports Drilldown single-portal Sheet stack, hidden parent state, pr-10 Back header, Escape pop, and live swap depth reset", async () => {
    await page.viewport(640, 812)

    function SheetDrilldownFixture() {
      const [section, setSection] = useState<string | null>(null)
      const [level1Note, setLevel1Note] = useState("")
      return (
        <main>
          <ResponsiveNavigationMenuDrilldown
            responsive={THREE_WAY}
            value={section}
            onValueChange={(next) => {
              setSection(next)
            }}
          >
            <ResponsiveNavigationMenuMobileTrigger
              render={<Button variant="outline" />}
            >
              Open Drilldown Sheet
            </ResponsiveNavigationMenuMobileTrigger>
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem value="docs">
                <ResponsiveNavigationMenuTrigger>
                  Documentation
                </ResponsiveNavigationMenuTrigger>
                <ResponsiveNavigationMenuContent>
                  <div className="flex flex-col gap-2">
                    <input
                      aria-label="Level 1 draft"
                      value={level1Note}
                      onChange={(e) => setLevel1Note(e.target.value)}
                    />
                    <ResponsiveNavigationMenuDrilldown>
                      <ResponsiveNavigationMenuList>
                        <ResponsiveNavigationMenuItem value="api">
                          <ResponsiveNavigationMenuTrigger>
                            API Reference
                          </ResponsiveNavigationMenuTrigger>
                          <ResponsiveNavigationMenuContent>
                            <ResponsiveNavigationMenuLink href="#hooks">
                              Hooks
                            </ResponsiveNavigationMenuLink>
                          </ResponsiveNavigationMenuContent>
                        </ResponsiveNavigationMenuItem>
                      </ResponsiveNavigationMenuList>
                    </ResponsiveNavigationMenuDrilldown>
                  </div>
                </ResponsiveNavigationMenuContent>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenuDrilldown>
          <output data-testid="sheet-section">{section ?? "none"}</output>
        </main>
      )
    }

    const view = await render(<SheetDrilldownFixture />)

    const trigger = page.getByRole("button", { name: "Open Drilldown Sheet" })
    await trigger.click()

    const docsTrigger = page.getByRole("button", { name: "Documentation" })
    await expect.element(docsTrigger).toBeVisible()

    // Single portal + single backdrop at depth 0
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(1)

    // Drill into Level 1 ("docs")
    await docsTrigger.click()
    await expect
      .element(page.getByTestId("sheet-section"))
      .toHaveTextContent("docs")

    // Still single portal + single backdrop; root panel mounted with hidden
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)
    expect(
      document.querySelectorAll('[data-slot="sheet-overlay"]').length,
    ).toBe(1)
    const rootPanel = document.querySelector<HTMLElement>(
      '[data-slot="action-sheet-drilldown-root"]',
    )
    expect(rootPanel?.hidden).toBe(true)

    // Wait for Sheet + @starting-style drilldown transition to settle before geometry check
    const activePanel = document.querySelector<HTMLElement>(
      '[data-slot="responsive-navigation-menu-drilldown-panel"][data-state="active"]',
    )!
    await waitForSettled(
      document.querySelector<HTMLElement>('[data-slot="sheet-content"]')!,
    )
    await waitForSettled(activePanel)

    // Back header clears SheetContent close X button (pr-12)
    const sheetCloseEl = document.querySelector<HTMLElement>(
      '[data-slot="sheet-close"]',
    )!
    const titleEl = activePanel.querySelector<HTMLElement>(
      '[data-action-sheet-part="sub-title"]',
    )!
    expect(titleEl.getBoundingClientRect().right).toBeLessThanOrEqual(
      sheetCloseEl.getBoundingClientRect().left + 1,
    )

    // Focus lands on Level-1 Back button
    const level1Back = document.querySelector<HTMLButtonElement>(
      '[data-slot="responsive-navigation-menu-drilldown-panel"][data-state="active"] [data-action-sheet-part="sub-back"]',
    )!
    await expect.poll(() => document.activeElement).toBe(level1Back)

    // Mutate state in Level 1 before drilling into Level 2
    const level1Input = page.getByRole("textbox", { name: "Level 1 draft" })
    await level1Input.fill("keep-me")

    // Drill into Level 2 ("api")
    const apiTrigger = page.getByRole("button", { name: "API Reference" })
    await apiTrigger.click()
    await expect
      .element(page.getByRole("link", { name: "Hooks" }))
      .toBeVisible()

    // Level 1 panel stays mounted with hidden
    const panels = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-slot="responsive-navigation-menu-drilldown-panel"]',
      ),
    )
    expect(panels.length).toBe(2)
    expect(panels[0]!.hidden).toBe(true)
    expect(panels[1]!.hidden).toBe(false)

    // Escape pops ONLY Level 2 -> back to Level 1 (Sheet stays open, Level 1 state preserved, focus returns to API Reference)
    await userEvent.keyboard("{Escape}")
    await expect.element(level1Input).toBeVisible()
    await expect.element(level1Input).toHaveValue("keep-me")
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)
    await expect.poll(() => document.activeElement).toBe(apiTrigger.element())

    // Second Escape pops Level 1 -> back to depth 0 (Sheet stays open, focus returns to Documentation)
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByTestId("sheet-section"))
      .toHaveTextContent("none")
    await expect.element(docsTrigger).toBeVisible()
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)
    await expect.poll(() => document.activeElement).toBe(docsTrigger.element())

    // Third Escape closes root Sheet and restores focus to MobileTrigger
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="sheet-content"]'))
      .toBeNull()
    await expect.poll(() => document.activeElement).toBe(trigger.element())

    await view.unmount()

    // Uncontrolled Drilldown live swap Sheet -> Drawer resets drill-in depth while keeping root open
    await page.viewport(640, 812)
    const swapView = await render(
      <main>
        <ResponsiveNavigationMenuDrilldown responsive={THREE_WAY}>
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Swap Drilldown
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="guides">
              <ResponsiveNavigationMenuTrigger>
                Guides
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenuLink href="#intro">
                  Intro Guide
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenuDrilldown>
      </main>,
    )

    await page.getByRole("button", { name: "Open Swap Drilldown" }).click()
    await page.getByRole("button", { name: "Guides" }).click()
    await expect
      .element(page.getByRole("link", { name: "Intro Guide" }))
      .toBeVisible()

    // Resize Sheet (640px) -> Drawer (375px): root stays OPEN, transient drill-in depth resets to 0
    await page.viewport(375, 812)
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(1)
    await expect
      .element(page.getByRole("button", { name: "Guides" }))
      .toBeVisible()

    await swapView.unmount()
  })

  it("hydrates SSR with zero warnings, passes axe-core on drop-in and Panel layouts, and renders demo cleanly", async () => {
    await page.viewport(1024, 768)

    const errorSpy = vi.spyOn(console, "error")
    const warnSpy = vi.spyOn(console, "warn")

    const ssrTree = (
      <ResponsiveProvider ssrBreakpoint="md" ssrInputCapability="fine">
        <ResponsiveNavigationMenu responsive={THREE_WAY}>
          <ResponsiveNavigationMenuMobileTrigger>
            Menu
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="docs">
              <ResponsiveNavigationMenuTrigger>
                Docs
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenuLink href="#guide">
                  Guide
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
            <ResponsiveNavigationMenuItem>
              <ResponsiveNavigationMenuLink href="#pricing" active>
                Pricing
              </ResponsiveNavigationMenuLink>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
      </ResponsiveProvider>
    )

    const container = document.createElement("div")
    document.body.appendChild(container)
    container.innerHTML = renderToString(ssrTree)
    const root = hydrateRoot(container, ssrTree)
    await nextFrames(4)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    const nativeAxe = await runAxe(document.body)
    expect(nativeAxe.violations).toEqual([])

    root.unmount()
    container.remove()

    // Drop-in layout axe check on Drawer (375px)
    await page.viewport(375, 812)
    const dropInView = await render(
      <main>
        <ResponsiveNavigationMenu responsive={THREE_WAY}>
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Drop-in Menu
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="features">
              <ResponsiveNavigationMenuTrigger>
                Features
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenuLink href="#fast">
                  Fast Setup
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
      </main>,
    )

    await page.getByRole("button", { name: "Drop-in Menu" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Navigation" }))
      .toBeVisible()
    await waitForSettled(
      document.querySelector<HTMLElement>('[data-slot="drawer-popup"]')!,
    )
    const dropInAxe = await runAxe(document.body)
    expect(dropInAxe.violations).toEqual([])
    await dropInView.unmount()

    // Panel layout (with Header/Title/Description/Footer superseding default aria-label) axe check on Sheet (640px)
    await page.viewport(640, 812)
    const panelView = await render(
      <main>
        <ResponsiveNavigationMenuDrilldown responsive={THREE_WAY}>
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Panel Menu
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuPanel>
            <ResponsiveNavigationMenuHeader>
              <ResponsiveNavigationMenuTitle>
                Custom Site Menu
              </ResponsiveNavigationMenuTitle>
              <ResponsiveNavigationMenuDescription>
                Choose a destination
              </ResponsiveNavigationMenuDescription>
            </ResponsiveNavigationMenuHeader>
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem value="company">
                <ResponsiveNavigationMenuTrigger>
                  Company
                </ResponsiveNavigationMenuTrigger>
                <ResponsiveNavigationMenuContent>
                  <ResponsiveNavigationMenuLink href="#about">
                    About Us
                  </ResponsiveNavigationMenuLink>
                </ResponsiveNavigationMenuContent>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuFooter>
              <Button variant="default" size="sm">
                Sign In
              </Button>
            </ResponsiveNavigationMenuFooter>
          </ResponsiveNavigationMenuPanel>
        </ResponsiveNavigationMenuDrilldown>
      </main>,
    )

    await page.getByRole("button", { name: "Panel Menu" }).click()
    const titledDialog = page.getByRole("dialog", { name: "Custom Site Menu" })
    await expect.element(titledDialog).toBeVisible()
    expect(titledDialog.element().getAttribute("aria-label")).toBeNull()
    await waitForSettled(
      document.querySelector<HTMLElement>('[data-slot="sheet-content"]')!,
    )

    const panelAxeDepth0 = await runAxe(document.body)
    expect(panelAxeDepth0.violations).toEqual([])

    await page.getByRole("button", { name: "Company" }).click()
    await expect
      .element(page.getByRole("link", { name: "About Us" }))
      .toBeVisible()
    await waitForSettled(
      document.querySelector<HTMLElement>(
        '[data-slot="responsive-navigation-menu-drilldown-panel"][data-state="active"]',
      )!,
    )
    const panelAxeDepth1 = await runAxe(document.body)
    expect(panelAxeDepth1.violations).toEqual([])
    await panelView.unmount()

    // Runnable demo renders cleanly at 375px and 1024px with zero console errors
    await page.viewport(375, 812)
    const demoView = await render(
      <main>
        <ResponsiveNavigationMenuDemo />
      </main>,
    )
    await expect
      .element(page.getByRole("button", { name: "Accordion Menu" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("button", { name: "Drilldown Menu" }))
      .toBeVisible()

    await page.viewport(1024, 768)
    await expect
      .element(page.getByRole("button", { name: "Products" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("button", { name: "Resources" }))
      .toBeVisible()

    expect(errorSpy).not.toHaveBeenCalled()
    await demoView.unmount()
  })

  it("restores focus to the drilldown trigger on Back when controlled open is toggled programmatically on Drawer", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    await page.viewport(375, 812)

    function ControlledDrilldownFixture() {
      const [open, setOpen] = useState(false)
      return (
        <main className="p-4">
          <Button
            variant="outline"
            onClick={() => setOpen((previous) => !previous)}
          >
            Toggle Controlled Drawer
          </Button>
          <ResponsiveNavigationMenuDrilldown
            responsive={THREE_WAY}
            open={open}
            onOpenChange={(nextOpen) => setOpen(nextOpen)}
          >
            <ResponsiveNavigationMenuPanel>
              <ResponsiveNavigationMenuHeader>
                <ResponsiveNavigationMenuTitle>
                  Controlled Drilldown
                </ResponsiveNavigationMenuTitle>
              </ResponsiveNavigationMenuHeader>
              <ResponsiveNavigationMenuList>
                <ResponsiveNavigationMenuItem value="products">
                  <ResponsiveNavigationMenuTrigger>
                    Products
                  </ResponsiveNavigationMenuTrigger>
                  <ResponsiveNavigationMenuContent>
                    <ResponsiveNavigationMenuLink href="#analytics">
                      Analytics
                    </ResponsiveNavigationMenuLink>
                  </ResponsiveNavigationMenuContent>
                </ResponsiveNavigationMenuItem>
              </ResponsiveNavigationMenuList>
            </ResponsiveNavigationMenuPanel>
          </ResponsiveNavigationMenuDrilldown>
        </main>
      )
    }

    const view = await render(<ControlledDrilldownFixture />)
    try {
      // Open root Drawer programmatically via controlled `open` prop
      await page
        .getByRole("button", { name: "Toggle Controlled Drawer" })
        .click()
      await expect
        .element(page.getByRole("dialog", { name: "Controlled Drilldown" }))
        .toHaveAttribute("data-surface", "drawer")
      await waitForSettled(
        document.querySelector<HTMLElement>('[data-slot="drawer-popup"]')!,
      )

      const productsTrigger = page.getByRole("button", { name: "Products" })
      await productsTrigger.click()
      await expect
        .element(page.getByRole("link", { name: "Analytics" }))
        .toBeVisible()

      const popups = document.querySelectorAll<HTMLElement>(
        '[data-slot="drawer-popup"]',
      )
      expect(popups.length).toBeGreaterThanOrEqual(2)
      await waitForSettled(popups[popups.length - 1]!)

      // Press Back inside nested drawer -> focus returns to Products trigger
      await page.getByRole("button", { name: "Back" }).click()
      await expect
        .element(page.getByRole("link", { name: "Analytics" }))
        .not.toBeInTheDocument()
      await expect
        .poll(() => document.activeElement)
        .toBe(productsTrigger.element())
    } finally {
      await view.unmount()
    }

    expect(errorSpy).not.toHaveBeenCalled()
  })

  it("opens nested Drawers and resolves section titles when Trigger and Content are wrapped in custom user components (click and controlled value)", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    function WrappedTrigger({ label }: { readonly label: string }) {
      return (
        <ResponsiveNavigationMenuTrigger>
          {label}
        </ResponsiveNavigationMenuTrigger>
      )
    }

    function WrappedContent({
      linkHref,
      linkLabel,
    }: {
      readonly linkHref: string
      readonly linkLabel: string
    }) {
      return (
        <ResponsiveNavigationMenuContent>
          <ResponsiveNavigationMenuLink href={linkHref}>
            {linkLabel}
          </ResponsiveNavigationMenuLink>
        </ResponsiveNavigationMenuContent>
      )
    }

    // 1. Click-opened wrapped items on Drawer (375px)
    await page.viewport(375, 812)
    const clickView = await render(
      <main>
        <ResponsiveNavigationMenuDrilldown responsive={THREE_WAY}>
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Wrapped Drawer
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="wrapped-products">
              <WrappedTrigger label="Wrapped Products" />
              <WrappedContent
                linkHref="#wrapped-analytics"
                linkLabel="Wrapped Analytics"
              />
            </ResponsiveNavigationMenuItem>
            <ResponsiveNavigationMenuItem>
              <ResponsiveNavigationMenuLink href="#direct-pricing">
                Direct Pricing
              </ResponsiveNavigationMenuLink>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenuDrilldown>
      </main>,
    )

    try {
      await page.getByRole("button", { name: "Open Wrapped Drawer" }).click()
      const wrappedTrigger = page.getByRole("button", {
        name: "Wrapped Products",
      })
      await expect.element(wrappedTrigger).toBeVisible()
      await expect
        .element(page.getByRole("link", { name: "Direct Pricing" }))
        .toBeVisible()

      await wrappedTrigger.click()
      await expect
        .element(page.getByRole("link", { name: "Wrapped Analytics" }))
        .toBeVisible()
      await expect
        .element(page.getByRole("heading", { name: "Wrapped Products" }))
        .toBeVisible()

      const popups = document.querySelectorAll<HTMLElement>(
        '[data-slot="drawer-popup"]',
      )
      expect(popups.length).toBe(2)
      await waitForSettled(popups[1]!)
      const drawerAxe = await runAxe(document.body)
      expect(drawerAxe.violations).toEqual([])
    } finally {
      await clickView.unmount()
    }

    // 2. Controlled `value` open (no click) on Drawer and Sheet
    function ControlledWrappedFixture() {
      const [open, setOpen] = useState(false)
      const [value, setValue] = useState<string | null>("wrapped-docs")
      return (
        <main>
          <Button variant="outline" onClick={() => setOpen(true)}>
            Open Controlled Wrapped
          </Button>
          <ResponsiveNavigationMenuDrilldown
            responsive={THREE_WAY}
            open={open}
            onOpenChange={(next) => setOpen(next)}
            value={value}
            onValueChange={(next) => setValue(next)}
          >
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem value="wrapped-docs">
                <WrappedTrigger label="Wrapped Docs" />
                <WrappedContent
                  linkHref="#wrapped-guide"
                  linkLabel="Wrapped Guide"
                />
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
          </ResponsiveNavigationMenuDrilldown>
        </main>
      )
    }

    await page.viewport(375, 812)
    const controlledDrawerView = await render(<ControlledWrappedFixture />)
    try {
      await page
        .getByRole("button", { name: "Open Controlled Wrapped" })
        .click()
      await expect
        .element(page.getByRole("link", { name: "Wrapped Guide" }))
        .toBeVisible()
      await expect
        .element(page.getByRole("heading", { name: "Wrapped Docs" }))
        .toBeVisible()
    } finally {
      await controlledDrawerView.unmount()
    }

    await page.viewport(640, 812)
    const controlledSheetView = await render(<ControlledWrappedFixture />)
    try {
      await page
        .getByRole("button", { name: "Open Controlled Wrapped" })
        .click()
      await expect
        .element(page.getByRole("link", { name: "Wrapped Guide" }))
        .toBeVisible()
      await expect
        .element(page.getByRole("heading", { name: "Wrapped Docs" }))
        .toBeVisible()
    } finally {
      await controlledSheetView.unmount()
    }

    expect(errorSpy).not.toHaveBeenCalled()
  })

  it("inherits Accordion presentation and emits a one-time dev console.warn when ResponsiveNavigationMenuDrilldown is nested inside an Accordion ResponsiveNavigationMenu", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    await page.viewport(375, 812)

    const view = await render(
      <main>
        <ResponsiveNavigationMenu responsive={THREE_WAY}>
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Accordion Parent
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="parent-sec">
              <ResponsiveNavigationMenuTrigger>
                Parent Section
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenuDrilldown aria-label="Mismatched nested">
                  <ResponsiveNavigationMenuList data-testid="nested-mismatched-list">
                    <ResponsiveNavigationMenuItem value="child-sec">
                      <ResponsiveNavigationMenuTrigger>
                        Child Section
                      </ResponsiveNavigationMenuTrigger>
                      <ResponsiveNavigationMenuContent>
                        <ResponsiveNavigationMenuLink
                          href="#child-link"
                          onClick={(e) => e.preventDefault()}
                        >
                          Child Link
                        </ResponsiveNavigationMenuLink>
                      </ResponsiveNavigationMenuContent>
                    </ResponsiveNavigationMenuItem>
                  </ResponsiveNavigationMenuList>
                </ResponsiveNavigationMenuDrilldown>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
      </main>,
    )

    try {
      await page.getByRole("button", { name: "Open Accordion Parent" }).click()
      await page.getByRole("button", { name: "Parent Section" }).click()

      const childTrigger = page.getByRole("button", { name: "Child Section" })
      await expect.element(childTrigger).toBeVisible()

      // One-time dev warning emitted when nested Drilldown mounts inside Accordion root
      const mismatchWarns = warnSpy.mock.calls.filter(([msg]) =>
        String(msg).includes("ResponsiveNavigationMenuDrilldown"),
      )
      expect(mismatchWarns.length).toBe(1)

      // Drawer: inherits Accordion presentation (no 2nd nested Drawer popup)
      const nestedList = page.getByTestId("nested-mismatched-list").element()
      expect(nestedList.getAttribute("data-slot")).toBe("accordion")
      await childTrigger.click()
      await expect
        .element(page.getByRole("link", { name: "Child Link" }))
        .toBeVisible()
      expect(
        document.querySelectorAll('[data-slot="drawer-popup"]').length,
      ).toBe(1)

      // Swap to Sheet (640px): still inherits Accordion presentation (trigger is interactive, not inert) and does NOT warn again
      await page.viewport(640, 812)
      await expect
        .poll(() => document.querySelector('[data-slot="sheet-content"]'))
        .not.toBeNull()
      await expect.element(childTrigger).toBeVisible()
      // Expand and collapse on Sheet to prove Accordion trigger is live
      await childTrigger.click()
      await expect
        .element(page.getByRole("link", { name: "Child Link" }))
        .toBeVisible()
      await childTrigger.click()
      await expect
        .element(page.getByRole("link", { name: "Child Link" }))
        .not.toBeInTheDocument()

      const mismatchWarnsAfterSwap = warnSpy.mock.calls.filter(([msg]) =>
        String(msg).includes("ResponsiveNavigationMenuDrilldown"),
      )
      expect(mismatchWarnsAfterSwap.length).toBe(1)

      await waitForSettled(
        document.querySelector<HTMLElement>('[data-slot="sheet-content"]')!,
      )
      const sheetAxe = await runAxe(document.body)
      expect(sheetAxe.violations).toEqual([])
    } finally {
      await view.unmount()
    }

    expect(errorSpy).not.toHaveBeenCalled()
  })

  it("preserves ref and HTML/ARIA attributes with custom render on Accordion List/Item and strips root-only props while forwarding DOM props on nested roots", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})

    // 1. Custom `render` on ResponsiveNavigationMenuList and ResponsiveNavigationMenuItem on Drawer (Accordion)
    await page.viewport(375, 812)
    let listNode: HTMLElement | null = null
    let itemNode: HTMLElement | null = null

    const accordionView = await render(
      <main>
        <ResponsiveNavigationMenu responsive={THREE_WAY}>
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Custom Accordion
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuList
            ref={(el) => {
              listNode = el
            }}
            id="custom-accordion-list"
            aria-label="Primary sections"
            data-testid="custom-accordion-list"
            render={<ol data-custom-list="yes" />}
          >
            <ResponsiveNavigationMenuItem
              ref={(el) => {
                itemNode = el
              }}
              value="sec-1"
              id="custom-accordion-item"
              data-testid="custom-accordion-item"
              render={<li data-custom-item="yes" />}
            >
              <ResponsiveNavigationMenuTrigger>
                Section One
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenu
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
                >
                  <ResponsiveNavigationMenuList>
                    <ResponsiveNavigationMenuItem>
                      <ResponsiveNavigationMenuLink
                        href="#nested-item"
                        onClick={(e) => e.preventDefault()}
                      >
                        Nested Item
                      </ResponsiveNavigationMenuLink>
                    </ResponsiveNavigationMenuItem>
                  </ResponsiveNavigationMenuList>
                </ResponsiveNavigationMenu>
                <span id="nested-heading">Secondary tools</span>
                <ResponsiveNavigationMenu
                  data-testid="adapted-nested-labelledby"
                  aria-labelledby="nested-heading"
                >
                  <ResponsiveNavigationMenuList>
                    <ResponsiveNavigationMenuItem>
                      <ResponsiveNavigationMenuLink
                        href="#nested-labelled"
                        onClick={(e) => e.preventDefault()}
                      >
                        Labelled Item
                      </ResponsiveNavigationMenuLink>
                    </ResponsiveNavigationMenuItem>
                  </ResponsiveNavigationMenuList>
                </ResponsiveNavigationMenu>
                <ResponsiveNavigationMenu
                  data-testid="adapted-nested-custom-render"
                  aria-label="Custom nav landmark"
                  render={<nav />}
                >
                  <ResponsiveNavigationMenuList>
                    <ResponsiveNavigationMenuItem>
                      <ResponsiveNavigationMenuLink
                        href="#nested-custom"
                        onClick={(e) => e.preventDefault()}
                      >
                        Custom Nav Item
                      </ResponsiveNavigationMenuLink>
                    </ResponsiveNavigationMenuItem>
                  </ResponsiveNavigationMenuList>
                </ResponsiveNavigationMenu>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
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
        "responsive-navigation-menu-nested",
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
        <ResponsiveNavigationMenu responsive={THREE_WAY}>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="parent">
              <ResponsiveNavigationMenuTrigger>
                Parent
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenu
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
                >
                  <ResponsiveNavigationMenuList>
                    <ResponsiveNavigationMenuItem>
                      <ResponsiveNavigationMenuLink href="#sub">
                        Sub Link
                      </ResponsiveNavigationMenuLink>
                    </ResponsiveNavigationMenuItem>
                  </ResponsiveNavigationMenuList>
                </ResponsiveNavigationMenu>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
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
        <ResponsiveNavigationMenu
          responsive={THREE_WAY}
          render={<section data-testid="rendered-native-root" />}
        >
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="resources">
              <ResponsiveNavigationMenuTrigger
                nativeButton={false}
                render={<span data-testid="native-span-trigger" />}
              >
                Resources
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent keepMounted>
                <ResponsiveNavigationMenuLink
                  data-testid="keep-mounted-link"
                  href="#guides"
                  onClick={(e) => e.preventDefault()}
                >
                  Guides
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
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
        <ResponsiveNavigationMenu
          responsive={THREE_WAY}
          render={<section data-testid="rendered-adapted-root" />}
        >
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Parity Accordion
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="docs">
              <ResponsiveNavigationMenuTrigger
                nativeButton={false}
                render={<span data-testid="accordion-span-trigger" />}
              >
                Docs
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent
                keepMounted
                data-testid="accordion-parity-content"
              >
                <ResponsiveNavigationMenu
                  render={<section data-testid="rendered-adapted-nested" />}
                >
                  <ResponsiveNavigationMenuList>
                    <ResponsiveNavigationMenuItem>
                      <ResponsiveNavigationMenuLink
                        href="#api"
                        onClick={(e) => e.preventDefault()}
                      >
                        API
                      </ResponsiveNavigationMenuLink>
                    </ResponsiveNavigationMenuItem>
                  </ResponsiveNavigationMenuList>
                </ResponsiveNavigationMenu>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenu>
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
        "responsive-navigation-menu-nested",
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
        <ResponsiveNavigationMenuDrilldown responsive={THREE_WAY}>
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Parity Drilldown
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="platform">
              <ResponsiveNavigationMenuTrigger
                nativeButton={false}
                render={<span data-testid="drilldown-span-trigger" />}
              >
                Platform
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent
                keepMounted
                data-testid="drilldown-parity-content"
              >
                <ResponsiveNavigationMenuLink
                  href="#edge"
                  onClick={(e) => e.preventDefault()}
                >
                  Edge Runtime
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
        </ResponsiveNavigationMenuDrilldown>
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
          '[data-slot="responsive-navigation-menu-drilldown-panel"][data-state="active"]',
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
      <ResponsiveNavigationMenuHeader data-testid="wrapped-nav-header">
        <MountProbe slot="h" />
        <ResponsiveNavigationMenuTitle data-testid="wrapped-nav-title">
          Wrapped Navigation
        </ResponsiveNavigationMenuTitle>
        <ResponsiveNavigationMenuDescription>
          Choose a destination
        </ResponsiveNavigationMenuDescription>
      </ResponsiveNavigationMenuHeader>
    )
    const WrappedFooter = () => (
      <ResponsiveNavigationMenuFooter data-testid="wrapped-nav-footer">
        <MountProbe slot="f" />
        <Button size="sm" variant="outline">
          Sign in
        </Button>
      </ResponsiveNavigationMenuFooter>
    )
    const WrappedProductsTrigger = () => (
      <ResponsiveNavigationMenuTrigger data-testid="wrapped-drilldown-trigger">
        Wrapped Products
      </ResponsiveNavigationMenuTrigger>
    )
    const WrappedPositioner = () => (
      <ResponsiveNavigationMenuPositioner align="end" />
    )

    // 1. Standalone desktop with wrapped Positioner keeps one stable <nav> node (zero root swap/remount)
    await page.viewport(1024, 768)
    const attachedNavs: HTMLElement[] = []
    const desktopView = await render(
      <main>
        <ResponsiveNavigationMenu
          responsive={THREE_WAY}
          ref={(n) => void (n && attachedNavs.push(n))}
        >
          <MountProbe slot="p" />
          <ResponsiveNavigationMenuList>
            <ResponsiveNavigationMenuItem value="docs">
              <ResponsiveNavigationMenuTrigger>
                Docs
              </ResponsiveNavigationMenuTrigger>
              <ResponsiveNavigationMenuContent>
                <ResponsiveNavigationMenuLink href="#guide">
                  Guide
                </ResponsiveNavigationMenuLink>
              </ResponsiveNavigationMenuContent>
            </ResponsiveNavigationMenuItem>
          </ResponsiveNavigationMenuList>
          <WrappedPositioner />
        </ResponsiveNavigationMenu>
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
        <ResponsiveNavigationMenuDrilldown responsive={THREE_WAY}>
          <ResponsiveNavigationMenuMobileTrigger
            render={<Button variant="outline" />}
          >
            Open Wrapped Sheet
          </ResponsiveNavigationMenuMobileTrigger>
          <ResponsiveNavigationMenuPanel>
            <WrappedHeader />
            <ResponsiveNavigationMenuList>
              <ResponsiveNavigationMenuItem value="products">
                <WrappedProductsTrigger />
                <ResponsiveNavigationMenuContent>
                  <ResponsiveNavigationMenuLink
                    href="#cloud"
                    onClick={(e) => e.preventDefault()}
                  >
                    Cloud
                  </ResponsiveNavigationMenuLink>
                </ResponsiveNavigationMenuContent>
              </ResponsiveNavigationMenuItem>
            </ResponsiveNavigationMenuList>
            <WrappedFooter />
          </ResponsiveNavigationMenuPanel>
        </ResponsiveNavigationMenuDrilldown>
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
      const bodyEl = q('[data-slot="responsive-navigation-menu-body"]')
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
      expect(
        q('[data-action-sheet-part="sub-title"]').textContent?.trim(),
      ).toBe("Wrapped Products")
      await waitForSettled(sheetPopup)
      expect((await runAxe(document.body)).violations).toEqual([])
    } finally {
      await view.unmount()
    }
  })
})
