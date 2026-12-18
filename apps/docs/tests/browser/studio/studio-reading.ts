import type { FrameLocator, Page } from "playwright"
import { expect } from "vitest"

export async function checkReadingNavbar(scope: FrameLocator | Page) {
  const navbar = scope.locator('[data-slot="navbar"]')
  const modes = scope.getByRole("group", { name: "Navbar preview mode" })
  const current = navbar.locator('a[aria-current="page"]')
  await modes.waitFor()
  await expect.poll(() => current.textContent()).toBe("overview")
  for (const [mode, behavior, chrome, chapter] of [
    ["floating", "pinned", "pill", "overlays"],
    ["sticky", "pinned", "full", "pickers"],
    ["hide-on-scroll", "retractable", "full", "overview"],
  ] as const) {
    await modes.getByRole("button", { name: mode, exact: true }).click()
    await expect.poll(() => navbar.getAttribute("data-behavior")).toBe(behavior)
    await expect.poll(() => navbar.getAttribute("data-chrome")).toBe(chrome)
    await navbar
      .getByRole("link", { name: chapter, exact: true })
      .press("Enter")
    await expect.poll(() => current.textContent()).toBe(chapter)
  }
}
