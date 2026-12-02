import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { App } from "../../../dev/App"
import { runAxe } from "../../setup/axe"

afterEach(() => {
  vi.restoreAllMocks()
})

describe("Vite dev harness showcase (Tier 1 & Tier 3)", () => {
  it("mounts all runnable Tier 1 and Tier 3 demos on desktop with zero console errors and passes axe", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    await page.viewport(1280, 900)
    const view = await render(<App />)

    await expect
      .element(page.getByRole("heading", { name: "shadcn-extended" }))
      .toBeVisible()

    const dialogSection = page.getByRole("region", { name: "ResponsiveDialog" })
    const popoverSection = page.getByRole("region", {
      name: "ResponsivePopover",
    })
    const dropdownSection = page.getByRole("region", {
      name: "ResponsiveDropdownMenu",
    })
    const sheetSection = page.getByRole("region", { name: "ResponsiveSheet" })

    await expect.element(dialogSection).toBeVisible()
    await expect.element(popoverSection).toBeVisible()
    await expect.element(dropdownSection).toBeVisible()
    await expect.element(sheetSection).toBeVisible()

    // Tier 3 runnable demos are mounted alongside Tier 1 demos.
    const hybridTooltipSection = page.getByRole("region", {
      name: "HybridTooltip",
    })
    const alertDialogSection = page.getByRole("region", {
      name: "ResponsiveAlertDialog",
    })
    const hoverCardSection = page.getByRole("region", {
      name: "ResponsiveHoverCard",
    })
    const breadcrumbSection = page.getByRole("region", {
      name: "ResponsiveBreadcrumb",
    })
    const navMenuSection = page.getByRole("region", {
      name: "ResponsiveNavigationMenu",
    })
    const menubarSection = page.getByRole("region", {
      name: "ResponsiveMenubar",
    })
    const actionBarSection = page.getByRole("region", {
      name: "ResponsiveActionBar",
    })
    const inspectorSection = page.getByRole("region", {
      name: "ResponsiveInspector",
    })

    await expect.element(hybridTooltipSection).toBeVisible()
    await expect.element(alertDialogSection).toBeVisible()
    await expect.element(hoverCardSection).toBeVisible()
    await expect.element(breadcrumbSection).toBeVisible()
    await expect.element(navMenuSection).toBeVisible()
    await expect.element(menubarSection).toBeVisible()
    await expect.element(actionBarSection).toBeVisible()
    await expect.element(inspectorSection).toBeVisible()

    const baseAxe = await runAxe(document.body)
    expect(baseAxe.violations).toEqual([])

    // Open and close ResponsiveDialog demo on desktop ("dialog" Native Surface).
    await dialogSection.getByRole("button", { name: "Edit Profile" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Edit profile" }))
      .toHaveAttribute("data-surface", "dialog")
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Edit profile" }))
      .not.toBeInTheDocument()

    // Open and close ResponsivePopover demo on desktop ("popover" Native Surface).
    await popoverSection.getByRole("button", { name: "Dimensions" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Dimensions" }))
      .toHaveAttribute("data-surface", "popover")
    await page.getByRole("button", { name: "Done" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Dimensions" }))
      .not.toBeInTheDocument()

    // Open and close ResponsiveDropdownMenu demo on desktop ("dropdown" Native Surface).
    await dropdownSection.getByRole("button", { name: "Actions" }).click()
    await expect
      .element(page.getByRole("menu"))
      .toHaveAttribute("data-surface", "dropdown")
    await userEvent.keyboard("{Escape}")
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument()

    // Open and close ResponsiveSheet demo on desktop ("sheet" Native Surface, edge "right").
    await sheetSection.getByRole("button", { name: "Edit profile" }).click()
    const desktopSheet = page.getByRole("dialog", { name: "Edit profile" })
    await expect.element(desktopSheet).toHaveAttribute("data-surface", "sheet")
    await expect.element(desktopSheet).toHaveAttribute("data-edge", "right")
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect.element(desktopSheet).not.toBeInTheDocument()

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("adapts demos across Breakpoints and ResponsiveProvider presets", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    await page.viewport(1280, 900)
    const view = await render(<App />)

    // Switch ResponsiveProvider preset to Left Sheet / Top Drawer.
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

    // Resize to mobile phone width: ResponsiveSheet adapts to Top Drawer under this preset.
    await page.viewport(390, 844)
    await sheetSection.getByRole("button", { name: "Edit profile" }).click()
    const topDrawer = page.getByRole("dialog", { name: "Edit profile" })
    await expect.element(topDrawer).toHaveAttribute("data-surface", "drawer")
    await expect.element(topDrawer).toHaveAttribute("data-edge", "top")

    const mobileAxe = await runAxe(document.body)
    expect(mobileAxe.violations).toEqual([])

    await page.getByRole("button", { name: "Cancel" }).click()
    await expect.element(topDrawer).not.toBeInTheDocument()

    // Switch to Coarse Pointer preset and verify Input Capability indicator and HybridTooltip adaptation.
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
      .element(
        page.getByText(
          "Invoices renew on the first day of each billing period.",
        ),
      )
      .toBeVisible()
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

    // HybridActionTooltip button still fires its primary action directly on coarse pointer.
    await hybridTooltipSection
      .getByRole("button", { name: "Archive (0)" })
      .click()
    await expect
      .element(
        hybridTooltipSection.getByRole("button", { name: "Archive (1)" }),
      )
      .toBeVisible()

    // ResponsiveAlertDialog adapts to locked Drawer on mobile width.
    const alertDialogSection = page.getByRole("region", {
      name: "ResponsiveAlertDialog",
    })
    await alertDialogSection
      .getByRole("button", { name: "Delete project" })
      .click()
    const alertDrawer = page.getByRole("alertdialog", {
      name: "Delete project?",
    })
    await expect.element(alertDrawer).toHaveAttribute("data-surface", "drawer")
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect.element(alertDrawer).not.toBeInTheDocument()

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })
})

describe("Tier 2 Vite dev harness showcase", () => {
  it("mounts all 8 runnable Tier 2 demos alongside Tier 1 on desktop with zero console errors and passes axe", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    await page.viewport(1280, 900)
    const view = await render(<App />)

    const tier2Regions = [
      "ResponsiveCombobox",
      "ResponsiveCommand",
      "ResponsiveDatePicker",
      "ResponsiveDateRangePicker",
      "ResponsiveSelect",
      "ResponsiveContextMenu",
      "ResponsiveFacetedFilter",
      "ResponsiveFilters",
    ] as const

    for (const regionName of tier2Regions) {
      await expect
        .element(page.getByRole("region", { name: regionName }))
        .toBeVisible()
    }

    const baseAxe = await runAxe(document.body)
    expect(baseAxe.violations).toEqual([])

    // Open and close ResponsiveCommandDialog on desktop ("dialog" Native Surface).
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

    // Open and close ResponsiveDatePicker on desktop ("popover" Native Surface).
    const datePickerSection = page.getByRole("region", {
      name: "ResponsiveDatePicker",
    })
    await datePickerSection
      .getByRole("button", { name: /Pick a date/i })
      .click()
    await expect
      .element(page.getByRole("dialog", { name: "Schedule date" }))
      .toHaveAttribute("data-surface", "popover")
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "Schedule date" }))
      .not.toBeInTheDocument()

    // Verify ResponsiveFilters renders inline bar controls on desktop.
    const filtersSection = page.getByRole("region", {
      name: "ResponsiveFilters",
    })
    await expect
      .element(filtersSection.getByRole("button", { name: /Status/i }))
      .toBeVisible()

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("adapts Tier 2 showcase demos to Drawer on phone width with zero console errors and passes axe", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})

    await page.viewport(390, 844)
    const view = await render(<App />)

    const filtersSection = page.getByRole("region", {
      name: "ResponsiveFilters",
    })
    await filtersSection.getByRole("button", { name: /Filters/i }).click()
    const filtersDrawer = page.getByRole("dialog", { name: "Filters" })
    await expect
      .element(filtersDrawer)
      .toHaveAttribute("data-surface", "drawer")

    const mobileAxe = await runAxe(document.body)
    expect(mobileAxe.violations).toEqual([])

    await filtersDrawer.getByRole("button", { name: "Cancel" }).click()
    await expect
      .poll(() => document.querySelector('[role="dialog"]'))
      .toBeNull()

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })
})
