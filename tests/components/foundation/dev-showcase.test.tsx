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
  "ResponsiveHeader",
] as const

afterEach(() => {
  vi.restoreAllMocks()
  if (window.location.hash !== "") {
    window.location.hash = ""
  }
})

describe("Vite dev harness showcase", () => {
  it("mounts all 22 runnable demos on desktop with zero console errors, zero unexpected external network calls, passes axe, and opens key overlays", async () => {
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

  it("navigates to the fullscreen ResponsiveHeader Playground via hash, updates controls interactively, passes axe, and returns to #showcase", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    const fetchSpy = vi.spyOn(globalThis, "fetch")

    await page.viewport(1280, 900)
    const view = await render(<App />)

    const headerSection = page.getByRole("region", { name: "ResponsiveHeader" })
    await expect.element(headerSection).toBeVisible()

    await headerSection
      .getByRole("button", { name: "Open Fullscreen Playground" })
      .click()

    await expect
      .poll(() => window.location.hash)
      .toBe("#playground/responsive-header")

    const playgroundHeader = document.querySelector(
      '[data-slot="responsive-header"]',
    )
    expect(playgroundHeader).not.toBeNull()
    expect(
      document.querySelector('[data-slot="responsive-header"]'),
    ).toHaveAttribute("data-preset", "morph-pill")

    await page.getByRole("button", { name: "floating-pill" }).click()
    await expect
      .poll(() =>
        document
          .querySelector('[data-slot="responsive-header"]')
          ?.getAttribute("data-preset"),
      )
      .toBe("floating-pill")

    await page.getByRole("button", { name: "Hide Controls" }).click()
    await expect
      .element(page.getByRole("button", { name: "Show Controls" }))
      .toBeVisible()
    await page.getByRole("button", { name: "Show Controls" }).click()

    const playgroundAxe = await runAxe(document.body)
    expect(playgroundAxe.violations).toEqual([])

    await page.getByRole("button", { name: "Back to Showcase" }).click()
    await expect.poll(() => window.location.hash).toBe("#showcase")
    await expect
      .element(page.getByRole("heading", { name: "shadcn-extended" }))
      .toBeVisible()

    expect(fetchSpy).not.toHaveBeenCalled()
    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })
})
