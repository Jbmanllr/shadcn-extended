import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { App } from "../../../dev/App"
import { runAxe } from "../../setup/axe"

const ALL_DEMO_REGIONS = [
  "ResponsiveDialog",
  "ResponsivePopover",
  "ResponsiveDropdownMenu",
  "ResponsiveSheet",
  "ResponsiveCombobox",
  "ResponsiveCommand",
  "ResponsiveDatePicker",
  "ResponsiveDateRangePicker",
  "TimePicker",
  "ResponsiveTimePicker",
  "TimeRangePicker",
  "ResponsiveTimeRangePicker",
  "DateTimePicker",
  "ResponsiveDateTimePicker",
  "ResponsiveSelect",
  "ResponsiveContextMenu",
  "FacetedFilter",
  "ResponsiveFacetedFilter",
  "ResponsiveFilters",
  "HybridTooltip",
  "ResponsiveAlertDialog",
  "ResponsiveHoverCard",
  "ResponsiveBreadcrumb",
  "ResponsiveNavigationMenu",
  "ResponsiveMenubar",
  "ResponsiveActionBar",
  "ResponsiveInspector",
  "Navbar",
  "ScrollProgress",
] as const

afterEach(() => {
  vi.restoreAllMocks()
  if (window.location.hash !== "") {
    window.location.hash = ""
  }
})

describe("Vite dev harness showcase", () => {
  it("mounts all 27 runnable demos including Navbar and ScrollProgress on desktop with zero console errors, zero unexpected external network calls, passes axe, and opens key overlays", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    const fetchSpy = vi.spyOn(globalThis, "fetch")

    await page.viewport(1280, 900)
    const view = await render(<App />)

    await expect
      .element(page.getByRole("heading", { name: "shadcn-extended" }))
      .toBeVisible()

    for (const regionName of ALL_DEMO_REGIONS) {
      await expect
        .element(page.getByRole("region", { name: regionName }))
        .toBeVisible()
    }
    expect(
      document.querySelectorAll('section[aria-labelledby^="demo-"]'),
    ).toHaveLength(ALL_DEMO_REGIONS.length)

    const baseAxe = await runAxe(document.body)
    expect(baseAxe.violations).toEqual([])

    const dialogSection = page.getByRole("region", { name: "ResponsiveDialog" })
    await dialogSection.getByRole("button", { name: "Edit Profile" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Edit profile" }))
      .toHaveAttribute("data-surface", "dialog")
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Edit profile" }))
      .not.toBeInTheDocument()

    const commandSection = page.getByRole("region", {
      name: "ResponsiveCommand",
    })
    await commandSection
      .getByRole("button", { name: /Open Command Palette/i })
      .click()
    await expect
      .element(page.getByRole("dialog", { name: "Command Palette" }))
      .toHaveAttribute("data-surface", "dialog")
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Command Palette" }))
      .not.toBeInTheDocument()

    const facetedFilterSection = page.getByRole("region", {
      name: "FacetedFilter",
    })
    await facetedFilterSection.getByRole("button", { name: /^Status/i }).click()
    await expect
      .element(page.getByRole("heading", { name: "Filter by status" }))
      .toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("heading", { name: "Filter by status" }))
      .not.toBeInTheDocument()

    const filtersSection = page.getByRole("region", {
      name: "ResponsiveFilters",
    })
    await expect
      .element(filtersSection.getByRole("button", { name: /Status/i }))
      .toBeVisible()

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("adapts showcase demos across Breakpoints and ResponsiveProvider presets on phone width", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    const fetchSpy = vi.spyOn(globalThis, "fetch")

    await page.viewport(1280, 900)
    const view = await render(<App />)

    await page
      .getByRole("combobox", { name: "ResponsiveProvider preset" })
      .click()
    await page.getByRole("option", { name: "Top Drawer / Left Sheet" }).click()

    const sheetSection = page.getByRole("region", { name: "ResponsiveSheet" })
    await sheetSection.getByRole("button", { name: "Edit profile" }).click()
    const leftSheet = page.getByRole("dialog", { name: "Edit profile" })
    await expect.element(leftSheet).toHaveAttribute("data-surface", "sheet")
    await expect.element(leftSheet).toHaveAttribute("data-edge", "left")
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect.element(leftSheet).not.toBeInTheDocument()

    await page.viewport(390, 844)
    await sheetSection.getByRole("button", { name: "Edit profile" }).click()
    const topDrawer = page.getByRole("dialog", { name: "Edit profile" })
    await expect.element(topDrawer).toHaveAttribute("data-surface", "drawer")
    await expect.element(topDrawer).toHaveAttribute("data-edge", "top")

    const mobileAxe = await runAxe(document.body)
    expect(mobileAxe.violations).toEqual([])

    await page.getByRole("button", { name: "Cancel" }).click()
    await expect.element(topDrawer).not.toBeInTheDocument()

    const filtersSection = page.getByRole("region", {
      name: "ResponsiveFilters",
    })
    await filtersSection.getByRole("button", { name: /Filters/i }).click()
    const filtersDrawer = page.getByRole("dialog", { name: "Filters" })
    await expect
      .element(filtersDrawer)
      .toHaveAttribute("data-surface", "drawer")
    await filtersDrawer.getByRole("button", { name: "Cancel" }).click()
    await expect
      .poll(() => document.querySelector('[role="dialog"]'))
      .toBeNull()

    await page
      .getByRole("combobox", { name: "ResponsiveProvider preset" })
      .click()
    await page.getByRole("option", { name: "Coarse Pointer" }).click()
    await expect
      .element(page.getByTestId("showcase-input-capability"))
      .toHaveTextContent("Input Capability: coarse")

    const hybridTooltipSection = page.getByRole("region", {
      name: "HybridTooltip",
    })
    await hybridTooltipSection
      .getByRole("button", { name: "Billing cycle details" })
      .click()
    await expect
      .poll(() =>
        document
          .querySelector(
            '[data-slot="popover-content"][data-surface="popover"]',
          )
          ?.getAttribute("data-surface"),
      )
      .toBe("popover")
    await userEvent.keyboard("{Escape}")

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("routes strictly to #playground/navbar, switches all 4 Edge Directions with opposite-corner dock placement and 14 scenarios, passes axe, and returns to #showcase", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    const fetchSpy = vi.spyOn(globalThis, "fetch")

    await page.viewport(1280, 900)
    const view = await render(<App />)

    // Unknown playground hash must fall back to the main showcase route.
    window.location.hash = "#playground/unknown"
    await expect
      .element(page.getByRole("heading", { name: "shadcn-extended" }))
      .toBeVisible()
    expect(document.querySelector('[data-testid="playground-root"]')).toBeNull()

    const navbarSection = page.getByRole("region", { name: "Navbar" })
    await expect.element(navbarSection).toBeVisible()
    await navbarSection
      .getByRole("button", { name: "Open Fullscreen Playground" })
      .click()

    await expect.poll(() => window.location.hash).toBe("#playground/navbar")

    const dock = page.getByTestId("playground-control-dock")
    await expect
      .element(dock)
      .toHaveAttribute("data-dock-corner", "bottom-right")
    await expect
      .element(page.getByTestId("playground-navbar"))
      .toHaveAttribute("data-edge", "top")
    await expect
      .element(page.getByTestId("playground-navbar"))
      .toHaveAttribute("data-preset", "morph-pill")
    expect(
      document.querySelector('[data-testid="inspector-offset-top"]')
        ?.textContent,
    ).not.toBe("0px")

    // Switch across bottom, right, and left Edge Directions and verify auto-corner dock placement
    const edgeGroup = page.getByRole("group", { name: "Edge Direction" })
    await edgeGroup.getByRole("button", { name: "bottom", exact: true }).click()
    await expect
      .element(page.getByTestId("playground-navbar"))
      .toHaveAttribute("data-edge", "bottom")
    await expect.element(dock).toHaveAttribute("data-dock-corner", "top-right")
    expect(
      document.querySelector('[data-testid="inspector-offset-bottom"]')
        ?.textContent,
    ).not.toBe("0px")

    await edgeGroup.getByRole("button", { name: "right", exact: true }).click()
    await expect
      .element(page.getByTestId("playground-navbar"))
      .toHaveAttribute("data-edge", "right")
    await expect
      .element(dock)
      .toHaveAttribute("data-dock-corner", "bottom-left")

    const presetGroup = page.getByRole("group", { name: "Bar preset" })
    await presetGroup.getByRole("button", { name: "rail", exact: true }).click()
    await edgeGroup.getByRole("button", { name: "left", exact: true }).click()
    await expect
      .element(page.getByTestId("playground-navbar"))
      .toHaveAttribute("data-edge", "left")
    await expect
      .element(dock)
      .toHaveAttribute("data-dock-corner", "bottom-right")

    const workbenchAxe = await runAxe(document.body)
    expect(workbenchAxe.violations).toEqual([])

    // Switch to 14 Real-World Scenarios mode and exercise Dual Navbar + Stock Sidebar scenes
    const modeGroup = page.getByRole("group", { name: "Playground mode" })
    await modeGroup.getByRole("button", { name: "14 Scenarios" }).click()

    await page.getByRole("combobox", { name: "Real-World Scenario" }).click()
    await page.getByRole("option", { name: /11 · Dual Navbar/i }).click()

    await expect
      .element(page.getByTestId("scenario-dual-top-navbar"))
      .toBeVisible()
    await expect
      .element(page.getByTestId("scenario-dual-bottom-navbar"))
      .toHaveAttribute("data-open", "")
    expect(
      document.querySelector('[data-testid="inspector-offset-top"]')
        ?.textContent,
    ).not.toBe("0px")
    expect(
      document.querySelector('[data-testid="inspector-offset-bottom"]')
        ?.textContent,
    ).not.toBe("0px")

    await page.getByTestId("scenario-dual-cross-trigger").click()
    await expect
      .poll(
        () =>
          document.querySelector('[data-testid="inspector-offset-bottom"]')
            ?.textContent,
      )
      .toBe("0px")

    const dualAxe = await runAxe(document.body)
    expect(dualAxe.violations).toEqual([])

    // Scenario 13: Stock Sidebar + mobile bottom "More" item opening stock Sidebar Sheet
    await page.getByRole("combobox", { name: "Real-World Scenario" }).click()
    await page.getByRole("option", { name: /13 · Stock Sidebar/i }).click()

    await page.viewport(390, 844)
    await expect
      .element(page.getByTestId("scenario-more-sheet-button"))
      .toBeVisible()
    await page.getByTestId("scenario-more-sheet-button").click()
    await expect
      .element(page.getByRole("dialog", { name: "Sidebar" }))
      .toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[role="dialog"]'))
      .toBeNull()

    const sidebarMobileAxe = await runAxe(document.body)
    expect(sidebarMobileAxe.violations).toEqual([])

    // Collapse/re-open dock and return to #showcase
    await page.viewport(1280, 900)
    await page.getByRole("button", { name: "Hide Controls" }).click()
    await expect
      .element(page.getByRole("button", { name: "Show Controls" }))
      .toBeVisible()
    await page.getByRole("button", { name: "Show Controls" }).click()

    await page.getByRole("button", { name: "Back to Showcase" }).click()
    await expect.poll(() => window.location.hash).toBe("#showcase")
    await expect
      .element(page.getByRole("heading", { name: "shadcn-extended" }))
      .toBeVisible()

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("exercises Workbench single-tree responsive edge transitions, Virtual Keyboard simulator, and Stock Sidebar Scenarios 12 & 14 with zero axe violations", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    window.location.hash = "#playground/navbar"
    await page.viewport(390, 844)
    const view = await render(<App />)

    const dock = page.getByTestId("playground-control-dock")
    const navbar = page.getByTestId("playground-navbar")

    // Single-tree bottom <-> left transition across Breakpoints without unmounting
    const responsiveGroup = page.getByRole("group", {
      name: "Responsive edge transition",
    })
    await responsiveGroup
      .getByRole("button", { name: "bottom <-> left" })
      .click()
    const navElementBefore = document.querySelector(
      '[data-testid="playground-navbar"]',
    )
    await expect.element(navbar).toHaveAttribute("data-edge", "bottom")
    await expect.element(dock).toHaveAttribute("data-dock-corner", "top-right")

    await page.viewport(1280, 900)
    await expect.element(navbar).toHaveAttribute("data-edge", "left")
    await expect
      .element(dock)
      .toHaveAttribute("data-dock-corner", "bottom-right")
    expect(document.querySelector('[data-testid="playground-navbar"]')).toBe(
      navElementBefore,
    )

    // Switch back to static bottom edge and exercise the Virtual Keyboard Simulator
    await responsiveGroup.getByRole("button", { name: "Static" }).click()
    await page
      .getByRole("group", { name: "Edge Direction" })
      .getByRole("button", { name: "bottom", exact: true })
      .click()
    await expect.element(navbar).toHaveAttribute("data-edge", "bottom")

    await page.getByRole("button", { name: "External Input + OSK" }).click()
    await expect
      .poll(() =>
        document
          .querySelector('[data-testid="playground-navbar"]')
          ?.hasAttribute("inert"),
      )
      .toBe(true)

    await page.getByRole("button", { name: "Close OSK" }).click()
    await expect
      .poll(() =>
        document
          .querySelector('[data-testid="playground-navbar"]')
          ?.hasAttribute("inert"),
      )
      .toBe(false)

    // Scenarios 12 & 14: Stock Sidebar compositions on desktop and phone
    const modeGroup = page.getByRole("group", { name: "Playground mode" })
    await modeGroup.getByRole("button", { name: "14 Scenarios" }).click()

    await page.getByRole("combobox", { name: "Real-World Scenario" }).click()
    await page.getByRole("option", { name: /12 · Stock Sidebar/i }).click()
    expect(document.querySelectorAll("main")).toHaveLength(1)
    expect((await runAxe(document.body)).violations).toEqual([])

    await page.getByRole("combobox", { name: "Real-World Scenario" }).click()
    await page.getByRole("option", { name: /14 · Stock Sidebar/i }).click()
    await expect
      .element(page.getByTestId("scenario-desktop-sidebar-trigger"))
      .toBeVisible()

    await page.viewport(390, 844)
    await expect
      .element(page.getByTestId("scenario-mobile-navbar-trigger"))
      .toBeVisible()
    await page.getByTestId("scenario-mobile-navbar-trigger").click()
    await expect
      .element(page.getByTestId("scenario-sidebar-toggleable-navbar"))
      .toHaveAttribute("data-open", "")
    expect((await runAxe(document.body)).violations).toEqual([])

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("renders all 23 DemoCards on 390x844 without clipped badges, narrow descriptions, or overflowing toggle controls, and shows active Breakpoint", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    await page.viewport(390, 844)
    const view = await render(<App />)

    await expect
      .element(page.getByTestId("showcase-breakpoint"))
      .toHaveTextContent("Breakpoint: base")
    await expect
      .element(page.getByTestId("showcase-input-capability"))
      .toBeVisible()

    const demoSections = Array.from(
      document.querySelectorAll<HTMLElement>(
        'section[aria-labelledby^="demo-"]',
      ),
    )
    expect(demoSections).toHaveLength(ALL_DEMO_REGIONS.length)

    const clippedBadges: string[] = []
    const narrowDescriptions: string[] = []
    const overflowingControls: string[] = []

    for (const section of demoSections) {
      const heading = section.querySelector("h3")?.textContent ?? "unknown"
      const card = section.querySelector<HTMLElement>('[data-slot="card"]')
      expect(card).not.toBeNull()
      const cardRect = card!.getBoundingClientRect()

      const header = section.querySelector<HTMLElement>(
        '[data-slot="card-header"]',
      )
      const headerBadges = Array.from(
        header?.querySelectorAll<HTMLElement>('[data-slot="badge"]') ?? [],
      )
      for (const badge of headerBadges) {
        const rect = badge.getBoundingClientRect()
        if (rect.right > cardRect.right + 1) {
          clippedBadges.push(
            `${heading}: badge right ${Math.round(rect.right)} > card right ${Math.round(cardRect.right)}`,
          )
        }
      }

      const description = header?.querySelector<HTMLElement>(
        '[data-slot="card-description"]',
      )
      expect(description).not.toBeNull()
      const descWidth = description!.getBoundingClientRect().width
      if (descWidth < 240) {
        narrowDescriptions.push(`${heading}: width ${Math.round(descWidth)}px`)
      }

      const toggleGroups = Array.from(
        section.querySelectorAll<HTMLElement>('[data-slot="toggle-group"]'),
      )
      for (const group of toggleGroups) {
        const rect = group.getBoundingClientRect()
        if (
          group.scrollWidth > group.clientWidth + 1 ||
          rect.right > cardRect.right + 1
        ) {
          overflowingControls.push(
            `${heading} (${group.getAttribute("aria-label") ?? "group"}): scrollWidth=${group.scrollWidth} clientWidth=${group.clientWidth} right=${Math.round(rect.right)} cardRight=${Math.round(cardRect.right)}`,
          )
        }
      }
    }

    expect(clippedBadges).toEqual([])
    expect(narrowDescriptions).toEqual([])
    expect(overflowingControls).toEqual([])

    const mobileAxe = await runAxe(document.body)
    expect(mobileAxe.violations).toEqual([])
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })
})
