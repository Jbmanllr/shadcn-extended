import type { FrameLocator, Page, Locator } from "playwright"
import { expect } from "vitest"

export async function exerciseOverflow(
  scope: FrameLocator | Page,
  navigation: boolean,
  selected: number,
  resize: (width: number) => Promise<void>,
) {
  const trigger = scope.getByRole("button", {
    name: navigation ? "More links" : "Show project ancestors",
  })
  const row = scope.getByRole("navigation", {
    name: navigation ? "Site" : "Project path",
  })
  const destination = navigation ? "SDK" : "Atlas"
  const item = (name: string) =>
    scope.getByRole("menuitem", { name, exact: true })
  const focused = async (target: Locator) => {
    await target.waitFor()
    await expect
      .poll(() =>
        target.evaluate((el) => el.ownerDocument.activeElement === el),
      )
      .toBe(true)
  }
  await resize(690)
  await trigger.waitFor()
  await expect.poll(() => row.evaluate((el) => el.clientWidth)).toBe(selected)
  await trigger.press("Enter")
  if (navigation) {
    await focused(item("Products"))
    await item("Products").press("ArrowRight")
    await focused(item("Overview"))
    await item("Overview").press("ArrowDown")
    expect(await item("SDK").getAttribute("aria-current")).toBe("page")
  } else {
    await focused(item("Projects"))
    await item("Projects").press("ArrowDown")
    expect(await row.locator('[aria-current="page"]').textContent()).toBe(
      "Settings",
    )
  }
  await focused(item(destination))
  await resize(390)
  const drawer = scope.getByRole("dialog", {
    name: navigation ? "More destinations" : "Project folders",
  })
  const link = drawer.getByRole("link", { name: destination })
  await focused(link)
  expect(await link.getAttribute("href")).toBe("#" + destination.toLowerCase())
  expect(await drawer.getByRole("link").allTextContents()).toEqual(
    navigation
      ? ["Overview", "SDK", "API", "Docs", "Pricing"]
      : ["Projects", "Atlas", "API"],
  )
  await resize(690)
  await focused(item(destination))
  if (navigation) await item("SDK").press("ArrowLeft")
  await item(navigation ? "Products" : "Atlas").press("Escape")
  await focused(trigger)
  await trigger.press("Enter")
  const first = item(navigation ? "Products" : "Projects")
  await focused(first)
  await first.press("Escape")
  await focused(trigger)
}
