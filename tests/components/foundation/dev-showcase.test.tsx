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
  "ResponsiveCommandDialog",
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
  document.documentElement.dir = ""
  if (window.location.hash !== "") {
    window.location.hash = ""
  }
})

describe("Vite dev harness showcase", () => {
  it("mounts all 30 runnable demos including Navbar and ScrollProgress on desktop with zero console errors, zero unexpected external network calls, passes axe, and opens key overlays", async () => {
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
        .element(page.getByRole("region", { name: regionName, exact: true }))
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
      .element(page.getByRole("dialog", { name: "Edit Profile" }))
      .toHaveAttribute("data-surface", "dialog")
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Edit Profile" }))
      .not.toBeInTheDocument()

    const commandSection = page.getByRole("region", {
      name: "ResponsiveCommandDialog",
      exact: true,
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
    await sheetSection.getByRole("button", { name: "Edit Profile" }).click()
    const leftSheet = page.getByRole("dialog", { name: "Edit Profile" })
    await expect.element(leftSheet).toHaveAttribute("data-surface", "sheet")
    await expect.element(leftSheet).toHaveAttribute("data-edge", "left")
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect.element(leftSheet).not.toBeInTheDocument()

    await page.viewport(390, 844)
    await sheetSection.getByRole("button", { name: "Edit Profile" }).click()
    const topDrawer = page.getByRole("dialog", { name: "Edit Profile" })
    await expect.element(topDrawer).toHaveAttribute("data-surface", "drawer")
    await expect.element(topDrawer).toHaveAttribute("data-edge", "top")

    const mobileAxe = await runAxe(document.body)
    expect(mobileAxe.violations).toEqual([])

    await page.getByRole("button", { name: "Cancel" }).click()
    await expect.element(topDrawer).not.toBeInTheDocument()

    const filtersSection = page.getByRole("region", {
      name: "ResponsiveFilters",
    })
    await filtersSection.getByRole("button", { name: /^Filters\b/i }).click()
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

  it("renders all 30 DemoCards on 390x844 without clipped badges, narrow descriptions, or overflowing toggle controls, and shows active Breakpoint", async () => {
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

  it("routes to #playground/time-pickers via Open Playground, exercises Time & DateTime/DST controls cleanly, and returns to #showcase", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    const fetchSpy = vi.spyOn(globalThis, "fetch")

    await page.viewport(1280, 900)
    const view = await render(<App />)

    const responsiveTimeSection = page.getByRole("region", {
      name: "ResponsiveTimePicker",
    })
    await expect.element(responsiveTimeSection).toBeVisible()
    await responsiveTimeSection
      .getByRole("button", { name: "Open Playground" })
      .click()

    await expect
      .poll(() => window.location.hash)
      .toBe("#playground/time-pickers")
    await expect
      .element(
        page.getByRole("heading", {
          name: "Time Pickers & DateTime/DST Playground",
        }),
      )
      .toBeVisible()

    // VirtualKeyboardProvider simulator sets and clears --drawer-keyboard-inset
    const oskGroup = page.getByRole("group", {
      name: "Time Pickers Playground virtual keyboard simulator",
    })
    await oskGroup.getByRole("button", { name: "Simulate OSK (280px)" }).click()
    await expect
      .element(page.getByTestId("time-playground-osk-badge"))
      .toHaveTextContent("VirtualKeyboardProvider inset: 280px")
    expect(
      document.documentElement.style.getPropertyValue(
        "--drawer-keyboard-inset",
      ),
    ).toBe("280px")
    await oskGroup.getByRole("button", { name: "OSK Closed (0px)" }).click()
    expect(
      document.documentElement.style.getPropertyValue(
        "--drawer-keyboard-inset",
      ),
    ).toBe("")

    // Time & TimeRange workbench controls: family, view, granularity, hourCycle, step (1 min), commitMode, Sticky Duration, allowOvernight
    const familyGroup = page.getByRole("group", {
      name: "Time Pickers Playground picker family",
    })
    const viewGroup = page.getByRole("group", {
      name: "Time Pickers Playground time view",
    })
    const stepGroup = page.getByRole("group", {
      name: "Time Pickers Playground minute step",
    })
    const hourCycleGroup = page.getByRole("group", {
      name: "Time Pickers Playground hour cycle",
    })
    const commitGroup = page.getByRole("group", {
      name: "Time Pickers Playground commit mode",
    })
    const stickyGroup = page.getByRole("group", {
      name: "Time Pickers Playground sticky duration",
    })
    const overnightGroup = page.getByRole("group", {
      name: "Time Pickers Playground allow overnight",
    })

    await hourCycleGroup.getByRole("button", { name: "24h" }).click()
    await stepGroup.getByRole("button", { name: "1 min" }).click()
    await stepGroup.getByRole("button", { name: "15 min" }).click()
    await commitGroup.getByRole("button", { name: "Staged" }).click()
    await viewGroup.getByRole("button", { name: "List" }).click()
    await familyGroup
      .getByRole("button", { name: "ResponsiveTimeRangePicker" })
      .click()
    await stickyGroup.getByRole("button", { name: "Preserve (Sticky)" }).click()
    await overnightGroup
      .getByRole("button", { name: "Allow overnight (+1d)" })
      .click()

    const timeStage = page.getByTestId("time-playground-stage")
    await timeStage.getByRole("button", { name: /09:00/i }).click()
    await expect
      .element(
        page.getByRole("dialog", {
          name: "ResponsiveTimeRangePicker Playground",
        }),
      )
      .toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect
      .element(
        page.getByRole("dialog", {
          name: "ResponsiveTimeRangePicker Playground",
        }),
      )
      .not.toBeInTheDocument()

    // DateTime & DST workbench controls: layout, dstDisambiguation, representative zones, bounds, showWeekNumber
    const dtLayoutGroup = page.getByRole("group", {
      name: "Time Pickers Playground datetime layout",
    })
    const dtDisambigGroup = page.getByRole("group", {
      name: "Time Pickers Playground DST disambiguation",
    })
    const dtZoneGroup = page.getByRole("group", {
      name: "Time Pickers Playground time zone",
    })
    const dtBoundsGroup = page.getByRole("group", {
      name: "Time Pickers Playground datetime bounds",
    })
    const dtWeeksGroup = page.getByRole("group", {
      name: "Time Pickers Playground showWeekNumber",
    })

    await dtLayoutGroup.getByRole("button", { name: "tabs" }).click()
    await dtDisambigGroup.getByRole("button", { name: "reject" }).click()
    await dtZoneGroup
      .getByRole("button", { name: "Australia/Lord_Howe" })
      .click()
    await dtZoneGroup.getByRole("button", { name: "Pacific/Apia" }).click()
    await dtZoneGroup.getByRole("button", { name: "America/New_York" }).click()
    await dtBoundsGroup
      .getByRole("button", { name: "minDateTime / maxDateTime" })
      .click()
    await dtWeeksGroup.getByRole("button", { name: "showWeekNumber" }).click()

    const desktopAxe = await runAxe(document.body)
    expect(desktopAxe.violations).toEqual([])

    // Verify phone viewport Drawer opens cleanly with zero axe violations
    await page.viewport(390, 844)
    const dtStage = page.getByTestId("datetime-playground-stage")
    await dtStage.getByRole("button", { name: /Nov 1, 2026/i }).click()
    const dtDrawer = page.getByRole("dialog", {
      name: "ResponsiveDateTimePicker DST Bench",
    })
    await expect.element(dtDrawer).toHaveAttribute("data-surface", "drawer")
    const mobileAxe = await runAxe(document.body)
    expect(mobileAxe.violations).toEqual([])

    await dtDrawer.getByRole("button", { name: "Cancel" }).click()
    await expect.element(dtDrawer).not.toBeInTheDocument()

    await page.viewport(1280, 900)
    await page.getByRole("button", { name: "Back to Showcase" }).click()
    await expect.poll(() => window.location.hash).toBe("#showcase")
    await expect
      .element(page.getByRole("heading", { name: "shadcn-extended" }))
      .toBeVisible()

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("maintains zero horizontal overflow in both LTR and RTL across desktop (1280px), tablet (768px), and mobile (390px) viewports", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    await page.viewport(1280, 900)
    const view = await render(<App />)

    await expect
      .element(page.getByRole("heading", { name: "shadcn-extended" }))
      .toBeVisible()

    const viewports = [
      { label: "desktop", width: 1280, height: 900 },
      { label: "tablet", width: 768, height: 1024 },
      { label: "mobile", width: 390, height: 844 },
    ] as const

    for (const dir of ["ltr", "rtl"] as const) {
      document.documentElement.dir = dir
      for (const vp of viewports) {
        await page.viewport(vp.width, vp.height)
        await new Promise((resolve) => requestAnimationFrame(resolve))
        await new Promise((resolve) => requestAnimationFrame(resolve))

        const { scrollWidth, clientWidth } = document.documentElement
        const offenders: string[] = []
        if (scrollWidth > clientWidth) {
          for (const el of document.querySelectorAll<HTMLElement>("*")) {
            const rect = el.getBoundingClientRect()
            if (rect.width === 0 || rect.height === 0) {
              continue
            }
            if (rect.left < -0.5 || rect.right > clientWidth + 0.5) {
              offenders.push(
                `${el.tagName.toLowerCase()}[data-slot=${el.dataset.slot ?? ""}]#${el.id || "-"} left=${rect.left.toFixed(1)} right=${rect.right.toFixed(1)} clientWidth=${clientWidth}`,
              )
              if (offenders.length >= 10) {
                break
              }
            }
          }
        }
        expect(
          scrollWidth,
          `${dir} ${vp.label} (${vp.width}px) overflow: scrollWidth=${scrollWidth} > clientWidth=${clientWidth}; offenders=${offenders.join("; ")}`,
        ).toBeLessThanOrEqual(clientWidth)
      }
    }

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("keeps static DemoCard shells memoized across ResponsiveProvider preset switches", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    await page.viewport(1280, 900)
    const view = await render(<App />)

    await expect
      .element(page.getByTestId("showcase-sheet-surface"))
      .toHaveTextContent("Inherited default: sheet (right)")

    const commandCard = document.querySelector(
      'section[aria-labelledby="demo-responsive-command-heading"]',
    )
    expect(commandCard).not.toBeNull()
    let commandCardMutations = 0
    const cardObserver = new MutationObserver((records) => {
      commandCardMutations += records.length
    })
    cardObserver.observe(commandCard!, {
      attributes: true,
      childList: true,
      subtree: true,
      characterData: true,
    })

    try {
      await page
        .getByRole("combobox", { name: "ResponsiveProvider preset" })
        .click()
      await page
        .getByRole("option", { name: "Top Drawer / Left Sheet" })
        .click()
      await expect
        .element(page.getByTestId("showcase-sheet-surface"))
        .toHaveTextContent("Inherited default: sheet (left)")

      expect(
        document.querySelector(
          'section[aria-labelledby="demo-responsive-command-heading"]',
        ),
      ).toBe(commandCard)
      expect(commandCardMutations).toBe(0)

      await page
        .getByRole("combobox", { name: "ResponsiveProvider preset" })
        .click()
      await page.getByRole("option", { name: "Always Drawer" }).click()
      await expect
        .element(page.getByTestId("showcase-sheet-surface"))
        .toHaveTextContent("Inherited default: drawer (bottom)")
      expect(commandCardMutations).toBe(0)

      await page
        .getByRole("combobox", { name: "ResponsiveProvider preset" })
        .click()
      await page.getByRole("option", { name: "Coarse Pointer" }).click()
      await expect
        .element(page.getByTestId("showcase-input-capability"))
        .toHaveTextContent("Input Capability: coarse")
      expect(commandCardMutations).toBe(0)
    } finally {
      cardObserver.disconnect()
    }

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("hardens Navbar Playground RTL dock placement, expanded rail separator, 390px mobile bottom floating-pill layout, and memoized headerSlots in Scenarios 6, 8, 11, and 14", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    window.location.hash = "#playground/navbar"
    await page.viewport(1280, 900)
    const view = await render(<App />)

    const dock = page.getByTestId("playground-control-dock")
    const navbar = page.getByTestId("playground-navbar")

    // 1. Expanded vertical left rail: NavbarSeparator sits in its own item; Pricing label > 0px & no rail overflow
    const presetGroup = page.getByRole("group", { name: "Bar preset" })
    await presetGroup.getByRole("button", { name: "rail", exact: true }).click()
    await page
      .getByRole("combobox", { name: "Navigation Rail railMode" })
      .click()
    await page.getByRole("option", { name: "expanded (240px)" }).click()
    await expect.element(navbar).toHaveAttribute("data-rail-mode", "expanded")

    const separatorEl = document.querySelector<HTMLElement>(
      '[data-slot="navbar-separator"]',
    )
    expect(separatorEl).not.toBeNull()
    const separatorItem = separatorEl!.closest('[data-slot="navbar-item"]')
    expect(separatorItem).not.toBeNull()
    expect(separatorItem!.querySelector('[data-slot="navbar-link"]')).toBeNull()

    const pricingLink = document.querySelector<HTMLElement>(
      '[data-slot="navbar-link"][href="#pricing"]',
    )
    expect(pricingLink).not.toBeNull()
    const pricingLabel = pricingLink!.querySelector<HTMLElement>(
      '[data-slot="navbar-label"]',
    )
    expect(pricingLabel).not.toBeNull()
    expect(pricingLabel!.getBoundingClientRect().width).toBeGreaterThan(20)
    const railRect = document
      .querySelector<HTMLElement>('[data-testid="playground-navbar"]')!
      .getBoundingClientRect()
    expect(separatorEl!.getBoundingClientRect().right).toBeLessThanOrEqual(
      railRect.right + 1,
    )
    expect((await runAxe(document.body)).violations).toEqual([])

    // 2. RTL physical-side dock awareness: left inline rail mirrors to physical right, so dock moves to bottom-left with zero overlap
    document.documentElement.dir = "rtl"
    await expect
      .element(dock)
      .toHaveAttribute("data-dock-corner", "bottom-left")
    const rtlRailRect = document
      .querySelector<HTMLElement>('[data-testid="playground-navbar"]')!
      .getBoundingClientRect()
    const rtlDockRect = document
      .querySelector<HTMLElement>('[data-testid="playground-control-dock"]')!
      .getBoundingClientRect()
    expect(rtlRailRect.left).toBeGreaterThan(900)
    expect(rtlDockRect.right).toBeLessThanOrEqual(rtlRailRect.left + 1)

    // Switch to right rail in RTL -> mirrors to physical left -> dock moves to bottom-right with zero overlap
    await page
      .getByRole("group", { name: "Edge Direction" })
      .getByRole("button", { name: "right", exact: true })
      .click()
    await expect
      .element(dock)
      .toHaveAttribute("data-dock-corner", "bottom-right")
    const rtlRightRailRect = document
      .querySelector<HTMLElement>('[data-testid="playground-navbar"]')!
      .getBoundingClientRect()
    const rtlRightDockRect = document
      .querySelector<HTMLElement>('[data-testid="playground-control-dock"]')!
      .getBoundingClientRect()
    expect(rtlRightRailRect.right).toBeLessThan(300)
    expect(rtlRightDockRect.left).toBeGreaterThanOrEqual(
      rtlRightRailRect.right - 1,
    )

    document.documentElement.dir = "ltr"

    // 3. Narrow 390px mobile bottom floating-pill: clean, non-overlapping links/actions and zero badge spillover
    await page.viewport(390, 844)
    await page
      .getByRole("group", { name: "Edge Direction" })
      .getByRole("button", { name: "bottom", exact: true })
      .click()
    await presetGroup
      .getByRole("button", { name: "floating-pill", exact: true })
      .click()
    await expect.element(navbar).toHaveAttribute("data-edge", "bottom")
    await expect.element(navbar).toHaveAttribute("data-preset", "floating-pill")

    const contentRect = document
      .querySelector<HTMLElement>('[data-testid="playground-navbar-content"]')!
      .getBoundingClientRect()
    expect(contentRect.left).toBeGreaterThanOrEqual(0)
    expect(contentRect.right).toBeLessThanOrEqual(390 + 1)

    const visibleNavLinks = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-testid="playground-navbar-content"] [data-slot="navbar-link"]',
      ),
    ).filter((el) => el.getBoundingClientRect().width > 0)
    expect(visibleNavLinks.length).toBeGreaterThanOrEqual(4)
    for (const link of visibleNavLinks) {
      const linkRect = link.getBoundingClientRect()
      expect(linkRect.left).toBeGreaterThanOrEqual(contentRect.left - 1)
      expect(linkRect.right).toBeLessThanOrEqual(contentRect.right + 1)
    }

    const visibleBadges = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-testid="playground-navbar-content"] [data-slot="navbar-badge"]',
      ),
    ).filter((el) => el.getBoundingClientRect().width > 0)
    for (const badge of visibleBadges) {
      const badgeRect = badge.getBoundingClientRect()
      expect(badgeRect.left).toBeGreaterThanOrEqual(contentRect.left - 1)
      expect(badgeRect.right).toBeLessThanOrEqual(contentRect.right + 1)
    }

    const visibleActions = Array.from(
      document.querySelectorAll<HTMLElement>(
        '[data-testid="playground-navbar-content"] [data-slot="navbar-actions"] button',
      ),
    ).filter((el) => el.getBoundingClientRect().width > 0)
    for (const action of visibleActions) {
      const actionRect = action.getBoundingClientRect()
      for (const link of visibleNavLinks) {
        const linkRect = link.getBoundingClientRect()
        const overlapsHorizontally =
          actionRect.left < linkRect.right - 1 &&
          actionRect.right > linkRect.left + 1
        expect(overlapsHorizontally).toBe(false)
      }
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
      document.documentElement.clientWidth,
    )
    expect((await runAxe(document.body)).violations).toEqual([])

    // 4. Memoized headerSlot in Scenarios 6, 8, 11, and 14: activeSection change keeps PlaygroundPageSections bailed out
    await page.viewport(1280, 900)
    await page
      .getByRole("group", { name: "Playground mode" })
      .getByRole("button", { name: "14 Scenarios" })
      .click()

    const scenariosToCheck = [
      {
        id: "6",
        option: /6 · On-demand/i,
        openBarFirst: true,
        targetHref: "#features",
        targetLabel: "Architecture",
      },
      {
        id: "8",
        option: /8 · Anchored vertical/i,
        openBarFirst: false,
        targetHref: "#pricing",
        targetLabel: "Pricing",
      },
      {
        id: "11",
        option: /11 · Dual Navbar/i,
        openBarFirst: false,
        targetHref: "#footer",
        targetLabel: "Runway",
      },
      {
        id: "14",
        option: /14 · Stock Sidebar/i,
        openBarFirst: false,
        targetHref: "#hero",
        targetLabel: "Overview",
      },
    ] as const

    for (const scenario of scenariosToCheck) {
      await page.getByRole("combobox", { name: "Real-World Scenario" }).click()
      await page.getByRole("option", { name: scenario.option }).click()
      await expect
        .element(page.getByTestId("playground-root"))
        .toHaveAttribute("data-scenario-id", scenario.id)

      if (scenario.openBarFirst) {
        await page.getByTestId("playground-ambient-trigger").click()
        await expect
          .element(page.getByTestId("playground-navbar"))
          .toHaveAttribute("data-open", "")
      }

      const heroEl = document.getElementById("hero")
      expect(heroEl).not.toBeNull()
      let heroMutations = 0
      const heroObserver = new MutationObserver((records) => {
        heroMutations += records.length
      })
      heroObserver.observe(heroEl!, {
        attributes: true,
        childList: true,
        subtree: true,
        characterData: true,
      })

      try {
        if (scenario.id === "14") {
          // Click sidebar destination button to change activeSection
          const sidebarBtn = page
            .getByRole("navigation", { name: "Workspace" })
            .getByRole("button", { name: scenario.targetLabel })
          await sidebarBtn.click()
          await expect.element(sidebarBtn).toHaveAttribute("data-active", "")
        } else {
          const navLink = document.querySelector<HTMLAnchorElement>(
            `a[href="${scenario.targetHref}"]`,
          )
          expect(navLink).not.toBeNull()
          navLink!.click()
          await expect
            .poll(() => navLink!.getAttribute("aria-current"))
            .toBe("page")
        }

        // Memoized PlaygroundPageSections keeps #hero mounted with zero DOM mutations on activeSection change
        expect(document.getElementById("hero")).toBe(heroEl)
        expect(
          heroMutations,
          `Scenario ${scenario.id} mutated #hero DOM on activeSection change`,
        ).toBe(0)
      } finally {
        heroObserver.disconnect()
      }
    }

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })
})
