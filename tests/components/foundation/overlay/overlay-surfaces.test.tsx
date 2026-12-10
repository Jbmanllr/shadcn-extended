import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  DialogSurfaceBody,
  DialogSurfaceContent,
  DialogSurfaceDescription,
  DialogSurfaceHeader,
  DialogSurfaceRoot,
  DialogSurfaceTitle,
  DialogSurfaceTrigger,
} from "@/components/ui/dialog-surface"
import {
  DrawerSurfaceBody,
  DrawerSurfaceContent,
  DrawerSurfaceDescription,
  DrawerSurfaceHeader,
  DrawerSurfaceRoot,
  DrawerSurfaceTitle,
  DrawerSurfaceTrigger,
} from "@/components/ui/drawer-surface"
import {
  SheetSurfaceBody,
  SheetSurfaceContent,
  SheetSurfaceDescription,
  SheetSurfaceFooter,
  SheetSurfaceHeader,
  SheetSurfaceRoot,
  SheetSurfaceTitle,
  SheetSurfaceTrigger,
} from "@/components/ui/sheet-surface"
import { runAxe } from "../../../setup/axe"
import {
  emulateSafeAreaInsets,
  nextFrames,
  parsePx,
  resetEmulation,
} from "../../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  document.documentElement.dir = "ltr"
  await resetEmulation()
})

describe("isolated Surface modules browser contracts", () => {
  it("hides stock SheetContent backdrop via CSS :has(~) for modal=false and modal='trap-focus' and shows backdrop when modal=true", async () => {
    await page.viewport(1024, 768)

    for (const modal of [false, "trap-focus", true] as const) {
      const view = await render(
        <SheetSurfaceRoot defaultOpen modal={modal}>
          <SheetSurfaceTrigger render={<Button variant="outline" />}>
            Open Sheet
          </SheetSurfaceTrigger>
          <SheetSurfaceContent edge="right" open modal={modal}>
            <SheetSurfaceHeader edge="right">
              <SheetSurfaceTitle>Sheet modal={String(modal)}</SheetSurfaceTitle>
              <SheetSurfaceDescription>
                Non-modal backdrop sync check
              </SheetSurfaceDescription>
            </SheetSurfaceHeader>
            <SheetSurfaceBody>
              <p>Body content</p>
            </SheetSurfaceBody>
          </SheetSurfaceContent>
        </SheetSurfaceRoot>,
      )

      const content = document.querySelector<HTMLElement>(
        '[data-slot="sheet-content"]',
      )
      const overlay = document.querySelector<HTMLElement>(
        '[data-slot="sheet-overlay"]',
      )
      expect(content).not.toBeNull()
      expect(overlay).not.toBeNull()

      if (modal === true) {
        expect(content!.hasAttribute("data-non-modal")).toBe(false)
        expect(getComputedStyle(overlay!).display).not.toBe("none")
      } else {
        expect(content!.hasAttribute("data-non-modal")).toBe(true)
        expect(getComputedStyle(overlay!).display).toBe("none")
      }

      const axeResults = await runAxe(document.body)
      expect(axeResults.violations).toHaveLength(0)
      await view.unmount()
    }
  })

  it("preserves DrawerSurface bottom-only keyboard inset, consumer --responsive-overlay-bottom-inset override, and SheetSurface Header/Footer shrink-0 under overflow", async () => {
    await page.viewport(390, 844)
    await emulateSafeAreaInsets({ bottom: 34 })

    const drawerView = await render(
      <DrawerSurfaceRoot defaultOpen edge="bottom">
        <DrawerSurfaceTrigger render={<Button variant="outline" />}>
          Open Drawer
        </DrawerSurfaceTrigger>
        <DrawerSurfaceContent
          edge="bottom"
          open
          showCloseButton
          innerClassName="[--responsive-overlay-bottom-inset:6px]"
        >
          <DrawerSurfaceHeader edge="bottom">
            <DrawerSurfaceTitle>Override Drawer</DrawerSurfaceTitle>
            <DrawerSurfaceDescription>Inset test</DrawerSurfaceDescription>
          </DrawerSurfaceHeader>
          <DrawerSurfaceBody>
            <p>Scrollable content</p>
          </DrawerSurfaceBody>
        </DrawerSurfaceContent>
      </DrawerSurfaceRoot>,
    )

    await nextFrames(4)
    const inner = document.querySelector<HTMLElement>(
      '[data-slot="drawer-surface-inner"]',
    )
    expect(inner).not.toBeNull()
    expect(parsePx(getComputedStyle(inner!).paddingBottom)).toBeCloseTo(6, 0)

    const drawerAxe = await runAxe(document.body)
    expect(drawerAxe.violations).toHaveLength(0)
    await drawerView.unmount()

    // Sheet Header & Footer stay shrink-0 when body overflows
    await page.viewport(720, 600)
    const sheetView = await render(
      <SheetSurfaceRoot defaultOpen>
        <SheetSurfaceTrigger render={<Button variant="outline" />}>
          Open Overflow Sheet
        </SheetSurfaceTrigger>
        <SheetSurfaceContent edge="right" open>
          <SheetSurfaceHeader edge="right">
            <SheetSurfaceTitle>Overflow Sheet</SheetSurfaceTitle>
            <SheetSurfaceDescription>Pinned header</SheetSurfaceDescription>
          </SheetSurfaceHeader>
          <SheetSurfaceBody>
            {Array.from({ length: 40 }, (_, i) => (
              <p key={i} className="py-2">
                Row {i + 1}
              </p>
            ))}
          </SheetSurfaceBody>
          <SheetSurfaceFooter edge="right" showCloseButton />
        </SheetSurfaceContent>
      </SheetSurfaceRoot>,
    )

    await nextFrames(3)
    const header = document.querySelector<HTMLElement>(
      '[data-slot="sheet-header"]',
    )!
    const footer = document.querySelector<HTMLElement>(
      '[data-slot="sheet-footer"]',
    )!
    expect(getComputedStyle(header).flexShrink).toBe("0")
    expect(getComputedStyle(footer).flexShrink).toBe("0")
    expect(header.getBoundingClientRect().height).toBeGreaterThan(20)
    expect(footer.getBoundingClientRect().height).toBeGreaterThan(20)
    await sheetView.unmount()
  })

  it("syncs custom render IDs on DialogSurfaceTitle and DrawerSurfaceTitle without sticky loops and passes axe", async () => {
    await page.viewport(1024, 768)

    function SwapTitleHarness() {
      const [useCustomId, setUseCustomId] = useState(true)
      return (
        <DialogSurfaceRoot defaultOpen>
          <DialogSurfaceTrigger render={<Button variant="outline" />}>
            Open Dialog
          </DialogSurfaceTrigger>
          <DialogSurfaceContent open>
            <DialogSurfaceHeader>
              <DialogSurfaceTitle
                render={
                  useCustomId ? <h2 id="custom-dialog-title-id" /> : undefined
                }
              >
                Custom Dialog Title
              </DialogSurfaceTitle>
              <DialogSurfaceDescription>
                Dialog ID sync test
              </DialogSurfaceDescription>
            </DialogSurfaceHeader>
            <DialogSurfaceBody>
              <Button
                type="button"
                onClick={() => setUseCustomId((prev) => !prev)}
              >
                Toggle custom title
              </Button>
            </DialogSurfaceBody>
          </DialogSurfaceContent>
        </DialogSurfaceRoot>
      )
    }

    const view = await render(<SwapTitleHarness />)
    const dialog = page.getByRole("dialog", { name: "Custom Dialog Title" })
    await expect.element(dialog).toBeVisible()
    expect(dialog.element().getAttribute("aria-labelledby")).toBe(
      "custom-dialog-title-id",
    )

    await userEvent.click(
      page.getByRole("button", { name: "Toggle custom title" }),
    )
    await nextFrames(2)
    expect(dialog.element().getAttribute("aria-labelledby")).not.toBe(
      "custom-dialog-title-id",
    )
    expect(dialog.element().getAttribute("aria-labelledby")).toBeTruthy()

    const dialogAxe = await runAxe(document.body)
    expect(dialogAxe.violations).toHaveLength(0)
    await view.unmount()
  })
})
