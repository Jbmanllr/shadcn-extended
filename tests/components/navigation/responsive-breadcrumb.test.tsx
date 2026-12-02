import { type ComponentProps, type MouseEvent } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { ResponsiveBreadcrumbDemo } from "../../../registry/base/examples/navigation/responsive-breadcrumb-demo"
import { Button } from "@/components/ui/button"
import {
  ResponsiveBreadcrumb,
  ResponsiveBreadcrumbEllipsisTrigger,
  ResponsiveBreadcrumbItem,
  ResponsiveBreadcrumbItems,
  ResponsiveBreadcrumbLink,
  ResponsiveBreadcrumbList,
  ResponsiveBreadcrumbMenu,
  ResponsiveBreadcrumbMenuContent,
  ResponsiveBreadcrumbMenuGroup,
  ResponsiveBreadcrumbMenuHeader,
  ResponsiveBreadcrumbMenuItem,
  ResponsiveBreadcrumbMenuTitle,
  ResponsiveBreadcrumbMenuTrigger,
  ResponsiveBreadcrumbPage,
  ResponsiveBreadcrumbSeparator,
  type ResponsiveBreadcrumbSegment,
} from "@/components/ui/responsive-breadcrumb"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { runAxe } from "../../setup/axe"

function nextFrames(count = 3): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count
    const step = () => {
      remaining -= 1
      if (remaining <= 0) {
        resolve()
      } else {
        requestAnimationFrame(step)
      }
    }
    requestAnimationFrame(step)
  })
}

async function resetEmulation(): Promise<void> {
  const session = cdp()
  await session.send("Emulation.setEmitTouchEventsForMouse", { enabled: false })
  await session.send("Emulation.setTouchEmulationEnabled", { enabled: false })
  await session.send("Emulation.clearDeviceMetricsOverride")
  await session.send("Emulation.setEmulatedMedia", { features: [] })
}

async function runBreadcrumbAxe() {
  return runAxe(document.body, { rules: { region: { enabled: false } } })
}

interface RouterLinkProps extends ComponentProps<"a"> {
  readonly to: string
  readonly onNavigate: (destination: string) => void
}

function RouterLink({ to, onNavigate, onClick, ...props }: RouterLinkProps) {
  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault()
    onClick?.(event)
    onNavigate(to)
  }

  return <a href={to} onClick={handleClick} {...props} />
}

const THREE_WAY = {
  base: { surface: "drawer", edge: "bottom" },
  sm: { surface: "sheet", edge: "right" },
  md: "dropdown",
} as const

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("ResponsiveBreadcrumb in Playwright Chromium", () => {
  it("hydrates SSR renderToString markup cleanly with zero warnings on desktop and mobile", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const segments: readonly ResponsiveBreadcrumbSegment[] = [
      { key: "home", label: "Home", href: "#home" },
      { key: "workspace", label: "Workspace", href: "#workspace" },
      { key: "engineering", label: "Engineering", href: "#engineering" },
      { key: "frontend", label: "Frontend", href: "#frontend" },
      { key: "components", label: "Components", href: "#components" },
    ]

    // Desktop default ssrBreakpoint="md" (collapsed to sm: 3, dropdown Surface)
    await page.viewport(800, 800)
    const desktopElement = (
      <ResponsiveBreadcrumb>
        <ResponsiveBreadcrumbList>
          <ResponsiveBreadcrumbItems items={segments} />
        </ResponsiveBreadcrumbList>
      </ResponsiveBreadcrumb>
    )

    const desktopContainer = document.createElement("div")
    desktopContainer.innerHTML = renderToString(desktopElement)
    document.body.appendChild(desktopContainer)
    const desktopRoot = hydrateRoot(desktopContainer, desktopElement)
    await nextFrames(3)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    await page.getByRole("button", { name: "Toggle breadcrumb menu" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Workspace" }))
      .toBeVisible()

    desktopRoot.unmount()
    desktopContainer.remove()

    // Mobile ssrBreakpoint="base" (collapsed to base: 2, drawer Surface)
    await page.viewport(390, 844)
    const mobileElement = (
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveBreadcrumb>
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItems items={segments} />
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
      </ResponsiveProvider>
    )

    const mobileContainer = document.createElement("div")
    mobileContainer.innerHTML = renderToString(mobileElement)
    document.body.appendChild(mobileContainer)
    const mobileRoot = hydrateRoot(mobileContainer, mobileElement)
    await nextFrames(3)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    await page.getByRole("button", { name: "Toggle breadcrumb menu" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Navigate to" }))
      .toHaveAttribute("data-surface", "drawer")

    mobileRoot.unmount()
    mobileContainer.remove()
  })

  it("adapts ellipsis and inline menus across dropdown, Drawer, and Sheet with router Link render parity, closeAll, zero warnings, finalFocus, and zero axe violations", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const onNavigate = vi.fn()

    const view = await render(
      <main className="p-8">
        <ResponsiveBreadcrumb responsive={THREE_WAY}>
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbLink
                render={<RouterLink to="/home" onNavigate={onNavigate} />}
              >
                Home
              </ResponsiveBreadcrumbLink>
            </ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbSeparator />
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbMenu>
                <ResponsiveBreadcrumbEllipsisTrigger />
                <ResponsiveBreadcrumbMenuContent>
                  <ResponsiveBreadcrumbMenuGroup>
                    <ResponsiveBreadcrumbMenuItem
                      render={<RouterLink to="/docs" onNavigate={onNavigate} />}
                    >
                      Documentation
                    </ResponsiveBreadcrumbMenuItem>
                    <ResponsiveBreadcrumbMenuItem
                      render={
                        <RouterLink to="/themes" onNavigate={onNavigate} />
                      }
                    >
                      Themes
                    </ResponsiveBreadcrumbMenuItem>
                  </ResponsiveBreadcrumbMenuGroup>
                </ResponsiveBreadcrumbMenuContent>
              </ResponsiveBreadcrumbMenu>
            </ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbSeparator />
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbMenu>
                <ResponsiveBreadcrumbMenuTrigger
                  render={<Button variant="ghost" size="sm" />}
                >
                  Components
                </ResponsiveBreadcrumbMenuTrigger>
                <ResponsiveBreadcrumbMenuContent>
                  <ResponsiveBreadcrumbMenuHeader>
                    <ResponsiveBreadcrumbMenuTitle>
                      Switch Component
                    </ResponsiveBreadcrumbMenuTitle>
                  </ResponsiveBreadcrumbMenuHeader>
                  <ResponsiveBreadcrumbMenuGroup>
                    <ResponsiveBreadcrumbMenuItem
                      render={
                        <RouterLink
                          to="/components/breadcrumb"
                          onNavigate={onNavigate}
                        />
                      }
                    >
                      Breadcrumb
                    </ResponsiveBreadcrumbMenuItem>
                  </ResponsiveBreadcrumbMenuGroup>
                </ResponsiveBreadcrumbMenuContent>
              </ResponsiveBreadcrumbMenu>
            </ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbSeparator />
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbPage>Current</ResponsiveBreadcrumbPage>
            </ResponsiveBreadcrumbItem>
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
      </main>,
    )

    // Verify strict <nav> > <ol> > <li> DOM validity
    const nav = document.querySelector<HTMLElement>('[data-slot="breadcrumb"]')
    const list = nav?.querySelector<HTMLOListElement>(
      ':scope > ol[data-slot="breadcrumb-list"]',
    )
    expect(nav?.tagName).toBe("NAV")
    expect(list).not.toBeNull()
    const directChildren = Array.from(list?.children ?? [])
    expect(directChildren.length).toBeGreaterThan(0)
    for (const child of directChildren) {
      expect(child.tagName).toBe("LI")
    }

    // Verify BreadcrumbLink router render parity
    const homeLink = page.getByRole("link", { name: "Home" })
    expect(homeLink.element().tagName).toBe("A")
    expect(homeLink.element().hasAttribute("type")).toBe(false)
    await homeLink.click()
    expect(onNavigate).toHaveBeenLastCalledWith("/home")

    // 1. Desktop "dropdown" Surface (>= md)
    await page.viewport(1024, 768)
    expect((await runBreadcrumbAxe()).violations).toEqual([])

    const ellipsisTrigger = page.getByRole("button", {
      name: "Toggle breadcrumb menu",
    })
    await expect
      .element(ellipsisTrigger)
      .toHaveAttribute("data-surface", "dropdown")
    await ellipsisTrigger.click()

    const dropdownPopup = document.querySelector<HTMLElement>(
      '[data-slot="dropdown-menu-content"]',
    )
    expect(dropdownPopup?.getAttribute("data-surface")).toBe("dropdown")
    expect(dropdownPopup?.getAttribute("data-align")).toBe("start")
    const docsDropdownItem = page.getByRole("menuitem", {
      name: "Documentation",
    })
    expect(docsDropdownItem.element().tagName).toBe("A")
    expect(docsDropdownItem.element().getAttribute("href")).toBe("/docs")
    expect(docsDropdownItem.element().hasAttribute("type")).toBe(false)
    expect((await runBreadcrumbAxe()).violations).toEqual([])

    await docsDropdownItem.click()
    expect(onNavigate).toHaveBeenLastCalledWith("/docs")
    await expect.element(docsDropdownItem).not.toBeInTheDocument()
    await expect.element(ellipsisTrigger).toHaveFocus()

    // Inline segment menu on "dropdown"
    const inlineTrigger = page.getByRole("button", { name: "Components" })
    await inlineTrigger.click()
    const inlineItem = page.getByRole("menuitem", { name: "Breadcrumb" })
    await expect.element(inlineItem).toBeVisible()
    await inlineItem.click()
    expect(onNavigate).toHaveBeenLastCalledWith("/components/breadcrumb")
    await expect.element(inlineItem).not.toBeInTheDocument()
    await expect.element(inlineTrigger).toHaveFocus()

    // 2. Tablet "sheet" Surface (sm..md)
    await page.viewport(700, 800)
    await expect
      .element(ellipsisTrigger)
      .toHaveAttribute("data-surface", "sheet")
    await ellipsisTrigger.click()

    const sheetDialog = page.getByRole("dialog", { name: "Navigate to" })
    await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(sheetDialog).toHaveAttribute("data-edge", "right")
    const docsSheetItem = page.getByRole("menuitem", { name: "Documentation" })
    expect(docsSheetItem.element().tagName).toBe("A")
    expect(docsSheetItem.element().hasAttribute("type")).toBe(false)
    expect((await runAxe(document.body)).violations).toEqual([])

    await docsSheetItem.click()
    expect(onNavigate).toHaveBeenLastCalledWith("/docs")
    await expect.element(sheetDialog).not.toBeInTheDocument()
    await expect.element(ellipsisTrigger).toHaveFocus()

    // Inline segment menu with MenuTitle supersedes default "Navigate to"
    await inlineTrigger.click()
    const titledSheetDialog = page.getByRole("dialog", {
      name: "Switch Component",
    })
    await expect.element(titledSheetDialog).toBeVisible()
    expect(titledSheetDialog.element().getAttribute("aria-label")).toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])
    await userEvent.keyboard("{Escape}")
    await expect.element(titledSheetDialog).not.toBeInTheDocument()

    // 3. Mobile "drawer" Surface (< sm)
    await page.viewport(390, 844)
    await expect
      .element(ellipsisTrigger)
      .toHaveAttribute("data-surface", "drawer")
    await ellipsisTrigger.click()

    const drawerDialog = page.getByRole("dialog", { name: "Navigate to" })
    await expect.element(drawerDialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(drawerDialog).toHaveAttribute("data-edge", "bottom")
    const docsDrawerItem = page.getByRole("menuitem", { name: "Documentation" })
    expect(docsDrawerItem.element().tagName).toBe("A")
    expect(docsDrawerItem.element().hasAttribute("type")).toBe(false)
    expect(
      docsDrawerItem.element().getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)
    expect((await runAxe(document.body)).violations).toEqual([])

    await docsDrawerItem.click()
    expect(onNavigate).toHaveBeenLastCalledWith("/docs")
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    await expect.element(ellipsisTrigger).toHaveFocus()

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("keeps the menu open with live-updated items on collapsed-to-collapsed resize and cleans up locks/backdrops on collapsed-to-uncollapsed resize", async () => {
    const onNavigate = vi.fn()
    const segments: readonly ResponsiveBreadcrumbSegment[] = [
      {
        key: "home",
        label: "Home",
        render: <RouterLink to="/home" onNavigate={onNavigate} />,
      },
      {
        key: "workspace",
        label: "Workspace",
        render: <RouterLink to="/workspace" onNavigate={onNavigate} />,
      },
      {
        key: "engineering",
        label: "Engineering",
        render: <RouterLink to="/engineering" onNavigate={onNavigate} />,
      },
      {
        key: "frontend",
        label: "Frontend",
        render: <RouterLink to="/frontend" onNavigate={onNavigate} />,
      },
      {
        key: "components",
        label: "Components",
        href: "/components",
      },
    ]

    await page.viewport(390, 844)
    const view = await render(
      <main className="p-6">
        <ResponsiveBreadcrumb responsive={THREE_WAY}>
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItems
              items={segments}
              collapse={{ base: 2, sm: 3, lg: Infinity }}
            />
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
      </main>,
    )

    // Final segment carries aria-current="page" even though href="/components" was supplied
    const currentPage = document.querySelector<HTMLElement>(
      '[data-slot="breadcrumb-page"]',
    )
    expect(currentPage?.textContent).toBe("Components")
    expect(currentPage?.getAttribute("aria-current")).toBe("page")
    expect(currentPage?.tagName).toBe("SPAN")

    // 1. Open collapsed menu at base (390px -> Drawer, maxItems: 2 -> 3 collapsed items)
    const ellipsisTrigger = page.getByRole("button", {
      name: "Toggle breadcrumb menu",
    })
    await ellipsisTrigger.click()
    await expect
      .element(page.getByRole("dialog", { name: "Navigate to" }))
      .toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByRole("menuitem", { name: "Workspace" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("menuitem", { name: "Engineering" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("menuitem", { name: "Frontend" }))
      .toBeVisible()

    // 2. Collapsed -> collapsed resize across Surface swap (base Drawer -> md Dropdown, maxItems: 3 -> 2 collapsed items)
    await page.viewport(800, 800)
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="dropdown-menu-content"]')
          ?.getAttribute("data-surface"),
      )
      .toBe("dropdown")
    await expect
      .element(page.getByRole("menuitem", { name: "Workspace" }))
      .toBeVisible()
    await expect
      .element(page.getByRole("menuitem", { name: "Engineering" }))
      .toBeVisible()
    // Frontend promoted out of collapsed menu into the visible breadcrumb tail
    await expect
      .element(page.getByRole("menuitem", { name: "Frontend" }))
      .not.toBeInTheDocument()
    await expect
      .element(page.getByRole("link", { name: "Frontend" }))
      .toBeVisible()

    // Closing returns finalFocus to the ellipsis trigger
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="dropdown-menu-content"]'))
      .toBeNull()
    await expect.element(ellipsisTrigger).toHaveFocus()

    // 3. Collapsed -> uncollapsed (lg: Infinity) while modal Drawer is open releases scroll locks, inertness, and backdrops
    await page.viewport(390, 844)
    await ellipsisTrigger.click()
    await expect
      .element(page.getByRole("dialog", { name: "Navigate to" }))
      .toHaveAttribute("data-surface", "drawer")

    await page.viewport(1200, 800)
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-overlay"]'))
      .toBeNull()
    await nextFrames(3)

    expect(document.querySelector('[data-slot="sheet-overlay"]')).toBeNull()
    expect(document.querySelector("[inert]")).toBeNull()
    expect(getComputedStyle(document.body).overflow).not.toBe("hidden")

    // All expanded links are interactive and focusable
    const workspaceLink = page.getByRole("link", { name: "Workspace" })
    await expect.element(workspaceLink).toBeVisible()
    workspaceLink.element().focus()
    await expect.element(workspaceLink).toHaveFocus()
    await workspaceLink.click()
    expect(onNavigate).toHaveBeenLastCalledWith("/workspace")

    // 4. Collapsed -> uncollapsed (lg: Infinity) while modal Sheet is open also cleans up cleanly
    await page.viewport(700, 800)
    await ellipsisTrigger.click()
    await expect
      .element(page.getByRole("dialog", { name: "Navigate to" }))
      .toHaveAttribute("data-surface", "sheet")

    await page.viewport(1200, 800)
    await expect
      .poll(() => document.querySelector('[data-slot="sheet-content"]'))
      .toBeNull()
    await expect
      .poll(() => document.querySelector('[data-slot="sheet-overlay"]'))
      .toBeNull()
    await nextFrames(3)

    expect(document.querySelector("[inert]")).toBeNull()
    expect(getComputedStyle(document.body).overflow).not.toBe("hidden")
    const engineeringLink = page.getByRole("link", { name: "Engineering" })
    await engineeringLink.click()
    expect(onNavigate).toHaveBeenLastCalledWith("/engineering")

    await view.unmount()
  })

  it("expands EllipsisTrigger hit area to >= 44x44px on coarse pointers without stretching row height and registers zero matchMedia listeners for short/static/manual breadcrumbs", async () => {
    // 1. Zero matchMedia listeners for manual, short, and static breadcrumbs
    const matchMediaSpy = vi.spyOn(window, "matchMedia")

    const zeroListenerView = await render(
      <div>
        <ResponsiveBreadcrumb aria-label="Manual static">
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbLink href="#a">A</ResponsiveBreadcrumbLink>
            </ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbSeparator />
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbPage>B</ResponsiveBreadcrumbPage>
            </ResponsiveBreadcrumbItem>
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
        <ResponsiveBreadcrumb aria-label="Short items">
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItems
              collapse={{ base: 2, sm: 3, lg: Infinity }}
              items={[
                { key: "home", label: "Home", href: "#home" },
                { key: "docs", label: "Docs", href: "#docs" },
              ]}
            />
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
        <ResponsiveBreadcrumb aria-label="Static collapse">
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItems
              collapse={Infinity}
              items={[
                { key: "one", label: "One", href: "#one" },
                { key: "two", label: "Two", href: "#two" },
                { key: "three", label: "Three", href: "#three" },
              ]}
            />
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
      </div>,
    )
    await nextFrames(2)
    expect(matchMediaSpy).not.toHaveBeenCalled()
    await zeroListenerView.unmount()
    matchMediaSpy.mockRestore()

    // 2. Coarse pointer 44x44px hit-area geometry via CSS ::after without stretching row height
    const session = cdp()
    await page.viewport(390, 844)
    await session.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    })
    await session.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    })

    const coarseView = await render(
      <main className="p-8">
        <ResponsiveBreadcrumb responsive="md">
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbLink href="#home">
                Home
              </ResponsiveBreadcrumbLink>
            </ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbSeparator />
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbMenu>
                <ResponsiveBreadcrumbEllipsisTrigger />
                <ResponsiveBreadcrumbMenuContent>
                  <ResponsiveBreadcrumbMenuGroup>
                    <ResponsiveBreadcrumbMenuItem>
                      Settings
                    </ResponsiveBreadcrumbMenuItem>
                  </ResponsiveBreadcrumbMenuGroup>
                </ResponsiveBreadcrumbMenuContent>
              </ResponsiveBreadcrumbMenu>
            </ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbSeparator />
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbPage>Profile</ResponsiveBreadcrumbPage>
            </ResponsiveBreadcrumbItem>
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
      </main>,
    )
    await nextFrames(2)

    expect(window.matchMedia("(pointer: coarse)").matches).toBe(true)

    const triggerEl = page
      .getByRole("button", { name: "Toggle breadcrumb menu" })
      .element() as HTMLButtonElement
    const buttonRect = triggerEl.getBoundingClientRect()
    // Button itself remains compact (size-7 = 28px), preserving single-line breadcrumb row height
    expect(buttonRect.height).toBeLessThanOrEqual(32)

    // ::after pseudo-element expands the hit area to 44x44px (-inset-2 = -8px on each side of 28px)
    const afterStyle = getComputedStyle(triggerEl, "::after")
    expect(afterStyle.position).toBe("absolute")
    expect(parseFloat(afterStyle.width)).toBeGreaterThanOrEqual(44)
    expect(parseFloat(afterStyle.height)).toBeGreaterThanOrEqual(44)

    // Hit-testing outside the 28px visual box but inside the 44px ::after region hits the button
    const hitOutsideVisualBox = document.elementFromPoint(
      buttonRect.left - 5,
      buttonRect.top - 5,
    )
    expect(hitOutsideVisualBox).toBe(triggerEl)

    // Opening Drawer renders >= 44px (min-h-11) Action Sheet rows
    await page.getByRole("button", { name: "Toggle breadcrumb menu" }).click()
    const settingsRow = page.getByRole("menuitem", { name: "Settings" })
    await expect.element(settingsRow).toBeVisible()
    expect(
      settingsRow.element().getBoundingClientRect().height,
    ).toBeGreaterThanOrEqual(44)

    await coarseView.unmount()
  })

  it("supports dir='rtl' layout alignment, separators, and bottom Drawer with zero axe violations", async () => {
    const segments: readonly ResponsiveBreadcrumbSegment[] = [
      { key: "home", label: "الرئيسية", href: "/home" },
      { key: "docs", label: "التوثيق", href: "/docs" },
      { key: "components", label: "المكونات", href: "/components" },
      { key: "current", label: "مسار التنقل", href: "/current" },
    ]

    await page.viewport(900, 800)
    const view = await render(
      <main dir="rtl" className="p-8">
        <ResponsiveBreadcrumb
          responsive={{
            base: { surface: "drawer", edge: "bottom" },
            md: "dropdown",
          }}
        >
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItems
              items={segments}
              collapse={{ base: 2, md: 3 }}
            />
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
      </main>,
    )

    const list = document.querySelector<HTMLOListElement>(
      '[data-slot="breadcrumb-list"]',
    )
    expect(list).not.toBeNull()
    expect(getComputedStyle(list!).direction).toBe("rtl")

    const homeRect = page
      .getByRole("link", { name: "الرئيسية" })
      .element()
      .getBoundingClientRect()
    const currentRect = document
      .querySelector<HTMLElement>('[data-slot="breadcrumb-page"]')!
      .getBoundingClientRect()
    // In RTL, the first segment starts to the right of the last segment
    expect(homeRect.left).toBeGreaterThan(currentRect.left)

    // Dropdown open in RTL
    const trigger = page.getByRole("button", { name: "Toggle breadcrumb menu" })
    await trigger.click()
    await expect
      .element(page.getByRole("menuitem", { name: "التوثيق" }))
      .toBeVisible()
    expect((await runBreadcrumbAxe()).violations).toEqual([])
    await userEvent.keyboard("{Escape}")

    // Bottom Drawer open in RTL (avoids upstream horizontal RTL bug shadcn-ui/ui#12847)
    await page.viewport(390, 844)
    await trigger.click()
    const rtlDrawer = page.getByRole("dialog", { name: "Navigate to" })
    await expect.element(rtlDrawer).toHaveAttribute("data-surface", "drawer")
    await expect.element(rtlDrawer).toHaveAttribute("data-edge", "bottom")
    await expect
      .element(page.getByRole("menuitem", { name: "التوثيق" }))
      .toBeVisible()
    expect((await runAxe(document.body)).violations).toEqual([])

    await view.unmount()
  })

  it("renders ResponsiveBreadcrumbDemo cleanly across desktop and mobile with working navigation and zero axe violations", async () => {
    await page.viewport(1200, 800)
    const view = await render(
      <main className="p-8">
        <ResponsiveBreadcrumbDemo />
      </main>,
    )

    expect((await runBreadcrumbAxe()).violations).toEqual([])

    // Manual breadcrumb ellipsis opens dropdown at 1200px
    const ellipsisButtons = page.getByRole("button", {
      name: "Toggle breadcrumb menu",
    })
    await ellipsisButtons.first().click()
    await page.getByRole("menuitem", { name: "Documentation" }).click()
    await expect
      .element(page.getByTestId("active-breadcrumb-path"))
      .toHaveTextContent("Active route: /docs")

    // Mobile viewport collapses declarative breadcrumb and opens Drawer
    await page.viewport(390, 844)
    await expect
      .poll(
        () =>
          document.querySelectorAll(
            'button[aria-label="Toggle breadcrumb menu"]',
          ).length,
      )
      .toBe(2)

    await ellipsisButtons.nth(1).click()
    await expect
      .element(page.getByRole("dialog", { name: "Navigate to" }))
      .toHaveAttribute("data-surface", "drawer")
    await page.getByRole("menuitem", { name: "Workspace" }).click()
    await expect
      .element(page.getByTestId("active-breadcrumb-path"))
      .toHaveTextContent("Active route: /workspace")
    expect((await runAxe(document.body)).violations).toEqual([])

    await view.unmount()
  })
})
