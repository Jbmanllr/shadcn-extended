import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import { ResponsiveInspectorDemo } from "../../../registry/base/examples/navigation/responsive-inspector-demo"
import { runAxe } from "../../setup/axe"
import { nextFrames } from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await page.viewport(1024, 768)
})

describe("ResponsiveInspectorDemo 3-stage peek", () => {
  it("renders unclipped 0.3 peek with clickable Details button, live KPI strip, Slider at 0.6, and scrollable telemetry at 1", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    await page.viewport(390, 844)
    const view = await render(
      <main className="p-4">
        <ResponsiveInspectorDemo />
      </main>,
    )

    try {
      await page.getByRole("button", { name: "Inspect Edge Gateway" }).click()
      const drawer = page.getByRole("dialog", { name: "Edge Gateway" })
      await expect.element(drawer).toBeVisible()
      await expect.element(drawer).toHaveAttribute("data-surface", "drawer")
      await nextFrames(6)

      await expect
        .element(drawer.getByText(/Healthy · eu-west-1/))
        .toBeVisible()

      const detailsButton = drawer.getByRole("button", { name: /Details/i })
      await expect.element(detailsButton).toBeVisible()
      await expect
        .element(detailsButton)
        .toHaveAttribute("aria-expanded", "false")

      const detailsEl = detailsButton.element() as HTMLButtonElement
      const closeButton = drawer.getByRole("button", { name: "Close" })
      await expect.element(closeButton).toBeVisible()

      // Wait for the 450ms Drawer entrance transition to settle before geometry checks
      await expect
        .poll(() => closeButton.element().getBoundingClientRect().bottom)
        .toBeLessThanOrEqual(window.innerHeight - 12)

      const detailsRect = detailsEl.getBoundingClientRect()
      const hitAtDetails = document.elementFromPoint(
        detailsRect.left + detailsRect.width / 2,
        detailsRect.top + detailsRect.height / 2,
      )
      expect(hitAtDetails !== null && detailsEl.contains(hitAtDetails)).toBe(
        true,
      )

      // Peek KPI strip tiles visible at 0.3
      const trafficTile = drawer.getByText("14.2k req/s")
      const latencyTile = drawer.getByText("p99 18ms")
      const opacityTile = drawer.getByText("85%").first()
      await expect.element(trafficTile).toBeVisible()
      await expect.element(latencyTile).toBeVisible()
      await expect.element(opacityTile).toBeVisible()

      // Footer cue & Close button unclipped with zero drawer-content overflow
      await expect
        .element(drawer.getByText("Swipe up for controls"))
        .toBeVisible()

      const drawerContent = document.querySelector<HTMLElement>(
        '[data-slot="drawer-content"]',
      )
      expect(drawerContent).not.toBeNull()
      expect(drawerContent!.scrollHeight).toBeLessThanOrEqual(
        drawerContent!.clientHeight + 1,
      )

      const footerEl = document.querySelector<HTMLElement>(
        '[data-slot="drawer-footer"]',
      )
      expect(footerEl).not.toBeNull()
      const footerRect = footerEl!.getBoundingClientRect()
      expect(
        opacityTile.element().getBoundingClientRect().bottom,
      ).toBeLessThanOrEqual(footerRect.top + 1)

      // Tapping sibling canvas node updates peek header & KPI tiles live
      await page.getByRole("button", { name: "Inspect Session Cache" }).click()
      const updatedDrawer = page.getByRole("dialog", { name: "Session Cache" })
      await expect.element(updatedDrawer).toBeVisible()
      await expect
        .element(updatedDrawer.getByText(/Healthy · us-east-1/))
        .toBeVisible()
      await expect.element(updatedDrawer.getByText("60%").first()).toBeVisible()

      // Stage 2 (0.6): reveals Layer opacity slider & routing/health details
      await updatedDrawer.getByRole("button", { name: /Details/i }).click()
      await expect.element(updatedDrawer.getByText(/Snap: 0\.6/)).toBeVisible()
      await expect
        .element(updatedDrawer.getByRole("slider", { name: "Layer opacity" }))
        .toBeVisible()
      await expect
        .element(updatedDrawer.getByText(/Routing & health/i))
        .toBeVisible()

      // Stage 3 (1): button flips to Collapse and telemetry list scrolls cleanly
      await updatedDrawer.getByRole("button", { name: /Details/i }).click()
      const collapseButton = updatedDrawer.getByRole("button", {
        name: /Collapse/i,
      })
      await expect.element(collapseButton).toBeVisible()
      await expect
        .element(collapseButton)
        .toHaveAttribute("aria-expanded", "true")
      await expect
        .element(updatedDrawer.getByText(/Recent telemetry events/i))
        .toBeVisible()

      await expect
        .poll(() => {
          const body = document.querySelector<HTMLElement>(
            '[data-slot="responsive-inspector-body"]',
          )
          return body !== null && body.scrollHeight > body.clientHeight
        })
        .toBe(true)

      expect((await runAxe(document.body)).violations).toEqual([])
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      await view.unmount()
    }
  })

  it("shows desktop Surface indicator and labels Dismissible | Peek-locked as mobile Drawer-only", async () => {
    await page.viewport(1280, 800)
    const view = await render(
      <main className="p-4">
        <ResponsiveInspectorDemo />
      </main>,
    )

    try {
      await expect.element(page.getByText(/Surface: Panel/i)).toBeVisible()
      await expect.element(page.getByText(/Mobile Drawer only/i)).toBeVisible()
      expect((await runAxe(document.body)).violations).toEqual([])
    } finally {
      await view.unmount()
    }
  })
})
