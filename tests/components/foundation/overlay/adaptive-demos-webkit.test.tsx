import { StrictMode } from "react"
import { afterEach, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { MenuListDemo } from "../../../../registry/shadcn/examples/menus/menu-list-demo"
import { ActionBarDemo } from "../../../../registry/shadcn/examples/navigation/action-bar-demo"
import { NavbarDemo } from "../../../../registry/shadcn/examples/navigation/navbar-demo"
import { DrilldownDemo } from "../../../../registry/shadcn/examples/overlays/drilldown-demo"

afterEach(async () => {
  await page.viewport(1280, 900)
})

it("reopens Settings at the root after outside dismissal interrupted by a resize", async () => {
  await page.viewport(390, 844)
  await render(
    <StrictMode>
      <DrilldownDemo />
    </StrictMode>,
  )
  const open = page.getByRole("button", { name: "Open settings" })
  const notifications = page.getByRole("button", { name: "Notifications" })
  await open.click()
  await notifications.click()
  await expect
    .element(page.getByRole("button", { name: "Quiet Hours" }))
    .toBeVisible()
  await userEvent.click(
    document.querySelector<HTMLElement>('[data-slot="drawer-viewport"]')!,
    { position: { x: 10, y: 15 } },
  )
  await expect
    .poll(() =>
      document.querySelector('[data-slot="drawer-popup"][data-ending-style]'),
    )
    .not.toBeNull()
  await page.viewport(1440, 844)
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
  await open.click()
  await expect.element(notifications).toBeVisible()
})

it("clears Share → Export after selecting a desktop action and reopening the Drawer", async () => {
  await page.viewport(390, 844)
  await render(
    <StrictMode>
      <MenuListDemo />
    </StrictMode>,
  )
  const open = page.getByRole("button", { name: "Document actions" })
  const rename = page.getByRole("menuitem", { name: /Rename/ })
  await open.click()
  await page.getByRole("menuitem", { name: "Share" }).click()
  await page.getByRole("menuitem", { name: "Export" }).click()
  await expect
    .element(page.getByRole("menuitem", { name: "Export PDF" }))
    .toBeVisible()
  await page.viewport(1440, 844)
  await rename.click()
  await expect.element(page.getByRole("menu")).not.toBeInTheDocument()
  await page.viewport(390, 844)
  await open.click()
  await expect.element(rename).toBeVisible()
})

it.each([2, 11] as const)(
  "keeps Navbar scenario %i on Explore across width changes",
  async (scenario) => {
    await page.viewport(1140, 844)
    await render(
      <StrictMode>
        <NavbarDemo defaultScenario={scenario} />
      </StrictMode>,
    )
    const platform = page.getByRole("button", { name: "Platform" })
    const explore = page.getByRole("link", { name: /Explore Bar Item Display/ })
    await platform.click()
    await expect.element(explore).toHaveAttribute("href", "#explore")
    explore.element().focus()
    await page.viewport(390, 844)
    await expect
      .element(page.getByRole("dialog"), { timeout: 1400 })
      .toBeVisible()
    await expect.element(explore).toHaveFocus()
    await page.viewport(1140, 844)
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await expect.element(explore).toHaveFocus()
    await expect
      .element(page.getByRole("link", { name: /Overview 4-edge/ }))
      .toHaveAttribute("aria-current", "page")
    await userEvent.keyboard("{Escape}")
    await expect.element(platform).toHaveFocus()
  },
)

it.each([2, 11] as const)(
  "releases Navbar scenario %i when desktop replaces Menu",
  async (scenario) => {
    await page.viewport(390, 844)
    await render(
      <StrictMode>
        <NavbarDemo defaultScenario={scenario} />
      </StrictMode>,
    )
    const region = page
      .getByRole("region", { name: "Navbar scroll preview" })
      .element()
    const menu = page.getByRole("button", { name: "Menu" })
    await menu.click()
    const drawer = page.getByRole("dialog", { name: "Product Navigation" })
    await expect.element(drawer).toBeVisible()
    expect(region.querySelector("[data-locked]")).not.toBeNull()
    await page.viewport(1024, 844)
    await expect.element(drawer).not.toBeInTheDocument()
    await expect.poll(() => region.querySelector("[data-locked]")).toBeNull()
    expect(region.contains(document.activeElement)).toBe(true)
    await page.viewport(390, 844)
    await expect.element(menu).toBeVisible()
    await new Promise(requestAnimationFrame)
    expect(drawer.query()).toBeNull()
  },
)

it.each([390, 1150])(
  "can duplicate a selection via More actions at %ipx",
  async (width) => {
    await page.viewport(width, 844)
    await render(
      <StrictMode>
        <ActionBarDemo />
      </StrictMode>,
    )
    await page.getByRole("button", { name: "Select all" }).click()
    await page.getByRole("button", { name: "More actions" }).click()
    await page.getByRole("menuitem", { name: "Duplicate" }).click()
    await expect
      .element(page.getByText(/0 selected.*Duplicated \(4\)/))
      .toBeVisible()
  },
)

it.each([false, true])(
  "reaches Delete in landscape with nested drawer %s",
  async (nested) => {
    await page.viewport(667, 375)
    const previous = document.body.style.zoom
    try {
      if (nested) document.body.style.zoom = "1.5"
      await render(
        <StrictMode>
          <MenuListDemo />
        </StrictMode>,
      )
      if (nested)
        await page.getByRole("button", { name: "Nested drawer" }).click()
      await page.getByRole("button", { name: "Document actions" }).click()
      if (nested) {
        await page.getByRole("menuitem", { name: "Share" }).click()
        await expect
          .element(page.getByRole("menuitem", { name: "Export" }))
          .toBeVisible()
        await page.getByRole("button", { name: "Back" }).click()
      }
      const last = page.getByRole("menuitem", { name: /^Delete/ })
      await last.click()
      await expect.element(page.getByText(/drawer · Delete/)).toBeVisible()
    } finally {
      document.body.style.zoom = previous
    }
  },
)
