import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import { Adaptive } from "@/components/ui/shadcn-extended/adaptive"
import {
  AlertDrawer,
  AlertDrawerAction,
  AlertDrawerCancel,
  AlertDrawerContent,
  AlertDrawerDescription,
  AlertDrawerFooter,
  AlertDrawerHeader,
  AlertDrawerTitle,
} from "@/components/ui/shadcn-extended/alert-drawer"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
import { runAxe } from "../../setup/axe"
import {
  nextFrames,
  parsePx,
  resetEmulation,
} from "../../setup/browser-helpers"

async function waitForDrawerPopupSettled(): Promise<HTMLElement> {
  let settled: HTMLElement | null = null
  await expect
    .poll(() => {
      const popup = document.querySelector<HTMLElement>(
        '[data-slot="drawer-popup"]',
      )
      if (
        !popup ||
        popup.hasAttribute("data-starting-style") ||
        popup.hasAttribute("data-ending-style")
      ) {
        return false
      }
      settled = popup
      return true
    })
    .toBe(true)
  await nextFrames(2)
  return settled!
}

afterEach(async () => {
  document.documentElement.dir = "ltr"
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("Overlay chrome harmonization (#200)", () => {
  it("swaps stock Drawer and Dialog via Adaptive overlay with zero axe violations", async () => {
    function StockAdaptiveDrawerDialog() {
      const overlay = useAdaptiveOverlay({ defaultOpen: true })
      const rootProps = overlay.getRootProps()
      const contentProps = overlay.getContentProps()

      return (
        <Adaptive
          overlay={overlay}
          base={
            <Drawer {...rootProps} swipeDirection="down">
              <DrawerContent {...contentProps}>
                <DrawerHeader>
                  <DrawerTitle>Adaptive Stock Overlay</DrawerTitle>
                  <DrawerDescription>
                    Composed with stock Drawer on small viewports.
                  </DrawerDescription>
                </DrawerHeader>
                <p className="p-4">Overlay body</p>
              </DrawerContent>
            </Drawer>
          }
          md={
            <Dialog {...rootProps}>
              <DialogContent {...contentProps}>
                <DialogHeader>
                  <DialogTitle>Adaptive Stock Overlay</DialogTitle>
                  <DialogDescription>
                    Composed with stock Dialog on desktop viewports.
                  </DialogDescription>
                </DialogHeader>
                <p>Overlay body</p>
              </DialogContent>
            </Dialog>
          }
        />
      )
    }

    await page.viewport(390, 844)
    const adaptiveView = await render(<StockAdaptiveDrawerDialog />)
    await waitForDrawerPopupSettled()
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Stock Overlay" }))
      .toHaveAttribute("data-slot", "drawer-popup")
    expect(document.querySelector('[data-slot="drawer-close"]')).toBeNull()

    await page.viewport(1200, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Stock Overlay" }))
      .toHaveAttribute("data-slot", "dialog-content")
    expect(document.querySelector('[data-slot="dialog-close"]')).not.toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])

    await page.getByRole("button", { name: "Close" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Adaptive Stock Overlay" }))
      .not.toBeInTheDocument()
    await adaptiveView.unmount()
  })

  it("applies innerClassName cascade overrides on AlertDrawer", async () => {
    await page.viewport(390, 844)
    const alertInnerView = await render(
      <AlertDrawer defaultOpen edge="bottom">
        <AlertDrawerContent innerClassName="gap-8 px-6">
          <AlertDrawerHeader>
            <AlertDrawerTitle>Alert innerClassName</AlertDrawerTitle>
            <AlertDrawerDescription>
              Verifies innerClassName forwarding.
            </AlertDrawerDescription>
          </AlertDrawerHeader>
          <AlertDrawerFooter>
            <AlertDrawerCancel>Cancel</AlertDrawerCancel>
            <AlertDrawerAction>Confirm</AlertDrawerAction>
          </AlertDrawerFooter>
        </AlertDrawerContent>
      </AlertDrawer>,
    )
    await waitForDrawerPopupSettled()
    const alertDrawerInner = document.querySelector<HTMLElement>(
      '[data-slot="alert-drawer-inner"]',
    )!
    expect(parsePx(getComputedStyle(alertDrawerInner).rowGap)).toBe(32)
    expect(parsePx(getComputedStyle(alertDrawerInner).paddingLeft)).toBe(24)
    expect((await runAxe(document.body)).violations).toEqual([])
    await alertInnerView.unmount()
  })
})
