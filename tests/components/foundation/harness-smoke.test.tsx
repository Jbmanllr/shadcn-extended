import { useState } from "react"
import { describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"

import { runAxe } from "../../setup/axe"

function SmokeDrawerHarness() {
  const [closedCount, setClosedCount] = useState(0)

  return (
    <div className="p-6">
      <Drawer
        onOpenChangeComplete={(open) => {
          if (!open) {
            setClosedCount((count) => count + 1)
          }
        }}
      >
        <DrawerTrigger render={<Button variant="outline" />}>
          Open smoke drawer
        </DrawerTrigger>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Harness Smoke Drawer</DrawerTitle>
            <DrawerDescription>
              Verifies Playwright Chromium, Tailwind v4, Drawer close
              completion, and axe-core focus-guard exclusion.
            </DrawerDescription>
          </DrawerHeader>
          <DrawerFooter>
            <DrawerClose render={<Button />}>Close drawer</DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
      <output data-testid="close-complete-count">{closedCount}</output>
    </div>
  )
}

describe("Vitest Browser Mode harness smoke test", () => {
  it("opens and closes stock Base UI Drawer cleanly with zero axe violations", async () => {
    await page.viewport(390, 844)
    await render(<SmokeDrawerHarness />)

    const openTrigger = page.getByRole("button", { name: "Open smoke drawer" })
    await expect.element(openTrigger).toBeVisible()
    await openTrigger.click()

    const heading = page.getByRole("heading", { name: "Harness Smoke Drawer" })
    await expect.element(heading).toBeVisible()

    const results = await runAxe(document.body)
    expect(results.violations).toEqual([])

    const closeButton = page.getByRole("button", { name: "Close drawer" })
    await closeButton.click()

    await expect.element(heading).not.toBeInTheDocument()
    await expect
      .element(page.getByTestId("close-complete-count"))
      .toHaveTextContent("1")
  })
})
