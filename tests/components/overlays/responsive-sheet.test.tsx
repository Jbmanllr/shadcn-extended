import { useRef, useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { ResponsiveSheetDemo } from "../../../registry/base/examples/overlays/responsive-sheet-demo"
import { Button } from "@/components/ui/button"
import {
  ResponsiveSheet,
  ResponsiveSheetBody,
  ResponsiveSheetClose,
  ResponsiveSheetContent,
  ResponsiveSheetDescription,
  ResponsiveSheetFooter,
  ResponsiveSheetHeader,
  ResponsiveSheetTitle,
  ResponsiveSheetTrigger,
  type ResponsiveSheetChangeEventDetails,
} from "@/components/ui/responsive-sheet"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"
import { runAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  nextFrames,
  parsePx,
  resetEmulation,
  supportsCdp,
} from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("ResponsiveSheet in Playwright Chromium", () => {
  it("hydrates SSR output with zero console warnings/errors and renders ResponsiveSheetDemo cleanly on both Surfaces", async () => {
    await page.viewport(1024, 768)

    const errorSpy = vi.spyOn(console, "error")
    const warnSpy = vi.spyOn(console, "warn")

    const tree = <ResponsiveSheetDemo />
    const ssrHtml = renderToString(tree)

    const container = document.createElement("div")
    container.innerHTML = ssrHtml
    document.body.appendChild(container)

    const root = hydrateRoot(container, tree)
    try {
      await nextFrames(4)
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()

      // Open on desktop (>= md -> right Sheet)
      const trigger = page.getByRole("button", { name: "Edit Profile" })
      await trigger.click()
      const sheet = page.getByRole("dialog", { name: "Edit Profile" })
      await expect.element(sheet).toBeVisible()
      await expect.element(sheet).toHaveAttribute("data-surface", "sheet")
      await expect.element(sheet).toHaveAttribute("data-edge", "right")
      await expect.element(sheet).toHaveAttribute("data-side", "right")
      await expect.element(sheet).toHaveAttribute("data-slot", "sheet-content")

      const nameInput = page.getByLabelText("Name").element()
      const usernameInput = page.getByLabelText("Username").element()
      expect(nameInput.getAttribute("name")).toBe("name")
      expect(nameInput.getAttribute("autocomplete")).toBe("name")
      expect(nameInput.getAttribute("spellcheck")).toBe("false")
      expect(usernameInput.getAttribute("name")).toBe("username")
      expect(usernameInput.getAttribute("autocomplete")).toBe("username")
      expect(usernameInput.getAttribute("spellcheck")).toBe("false")
      await expect
        .element(page.getByRole("button", { name: "Save Changes" }))
        .toBeVisible()

      const sheetAxe = await runAxe(document.body)
      expect(sheetAxe.violations).toEqual([])

      // Resize to mobile (< md -> bottom Drawer)
      await page.viewport(390, 844)
      const drawer = page.getByRole("dialog", { name: "Edit Profile" })
      await expect.element(drawer).toHaveAttribute("data-surface", "drawer")
      await expect.element(drawer).toHaveAttribute("data-edge", "bottom")
      await expect.element(drawer).toHaveAttribute("data-slot", "drawer-popup")

      const drawerAxe = await runAxe(document.body)
      expect(drawerAxe.violations).toEqual([])

      await page.getByRole("button", { name: "Cancel" }).click()
      await expect.element(drawer).not.toBeInTheDocument()
    } finally {
      root.unmount()
      container.remove()
    }
  })

  it("morphs Drawer ↔ Drawer (bottom ↔ right) in place with zero DOM unmount, re-oriented swipe handle, and clean right-edge geometry", async () => {
    await page.viewport(390, 844)

    await render(
      <ResponsiveSheet
        defaultOpen
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          md: { surface: "drawer", edge: "right" },
        }}
        drawerProps={{ showSwipeHandle: true }}
      >
        <ResponsiveSheetTrigger render={<Button variant="outline" />}>
          Open morphing drawer
        </ResponsiveSheetTrigger>
        <ResponsiveSheetContent>
          <ResponsiveSheetHeader>
            <ResponsiveSheetTitle>Morphing Drawer</ResponsiveSheetTitle>
            <ResponsiveSheetDescription>
              Stays mounted across Edge Direction changes.
            </ResponsiveSheetDescription>
          </ResponsiveSheetHeader>
          <ResponsiveSheetBody>
            <input
              data-testid="drawer-morph-input"
              aria-label="Draft note"
              defaultValue=""
            />
          </ResponsiveSheetBody>
        </ResponsiveSheetContent>
      </ResponsiveSheet>,
    )

    const dialog = page.getByRole("dialog", { name: "Morphing Drawer" })
    await expect.element(dialog).toBeVisible()
    await expect.element(dialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(dialog).toHaveAttribute("data-edge", "bottom")
    await expect.element(dialog).toHaveAttribute("data-swipe-direction", "down")
    await expect.element(dialog).toHaveAttribute("data-swipe-axis", "y")

    const inputBefore = document.querySelector(
      '[data-testid="drawer-morph-input"]',
    ) as HTMLInputElement | null
    expect(inputBefore).not.toBeNull()

    await page.getByTestId("drawer-morph-input").fill("Preserve me on morph")

    const handleBefore = document.querySelector(
      '[data-slot="drawer-swipe-handle"]',
    ) as HTMLElement | null
    expect(handleBefore).not.toBeNull()
    const handleRectBefore = handleBefore!.getBoundingClientRect()
    expect(handleRectBefore.width).toBeGreaterThan(handleRectBefore.height)

    // Resize across md -> morphs bottom -> right in place with zero unmount
    await page.viewport(1024, 768)
    await expect.element(dialog).toHaveAttribute("data-edge", "right")
    await expect
      .element(dialog)
      .toHaveAttribute("data-swipe-direction", "right")
    await expect.element(dialog).toHaveAttribute("data-swipe-axis", "x")
    await nextFrames(6)

    const inputAfterRight = document.querySelector(
      '[data-testid="drawer-morph-input"]',
    ) as HTMLInputElement | null
    expect(inputAfterRight).toBe(inputBefore)
    expect(inputAfterRight?.value).toBe("Preserve me on morph")

    // Swipe handle re-orients to vertical bar (height > width)
    const handleAfterRight = document.querySelector(
      '[data-slot="drawer-swipe-handle"]',
    ) as HTMLElement | null
    expect(handleAfterRight).toBe(handleBefore)
    const handleRectRight = handleAfterRight!.getBoundingClientRect()
    expect(handleRectRight.height).toBeGreaterThan(handleRectRight.width)

    // Popup moves cleanly to right edge with full viewport height and zero stuck transform/height
    const popupEl = document.querySelector(
      '[data-slot="drawer-popup"]',
    ) as HTMLElement
    await expect
      .poll(() => Math.abs(popupEl.getBoundingClientRect().right - 1024))
      .toBeLessThanOrEqual(2)
    await expect
      .poll(() => popupEl.getBoundingClientRect().top)
      .toBeLessThanOrEqual(2)
    await expect
      .poll(() => popupEl.getBoundingClientRect().height)
      .toBeGreaterThanOrEqual(760)
    expect(popupEl.getBoundingClientRect().width).toBeLessThan(1024)

    // Resize back to mobile -> morphs right -> bottom with identical DOM node
    await page.viewport(390, 844)
    await expect.element(dialog).toHaveAttribute("data-edge", "bottom")
    await expect.element(dialog).toHaveAttribute("data-swipe-direction", "down")
    await expect.element(dialog).toHaveAttribute("data-swipe-axis", "y")
    await nextFrames(6)

    const inputAfterBottom = document.querySelector(
      '[data-testid="drawer-morph-input"]',
    ) as HTMLInputElement | null
    expect(inputAfterBottom).toBe(inputBefore)
    expect(inputAfterBottom?.value).toBe("Preserve me on morph")
  })

  it("suspends drawerProps.snapPoints on vertical ↔ horizontal Drawer morphs, re-engages on return, and warns only when no vertical Drawer Breakpoint exists", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    const errorSpy = vi.spyOn(console, "error")
    await page.viewport(390, 844)

    const morphView = await render(
      <ResponsiveSheet
        defaultOpen
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          md: { surface: "drawer", edge: "right" },
        }}
        drawerProps={{ snapPoints: [0.5, 1], defaultSnapPoint: 0.5 }}
      >
        <ResponsiveSheetContent>
          <ResponsiveSheetHeader>
            <ResponsiveSheetTitle>Snap Points Drawer</ResponsiveSheetTitle>
            <ResponsiveSheetDescription>
              Snap points apply strictly on vertical edges.
            </ResponsiveSheetDescription>
          </ResponsiveSheetHeader>
          <ResponsiveSheetBody>
            <div style={{ height: "900px" }}>Scrollable content</div>
          </ResponsiveSheetBody>
        </ResponsiveSheetContent>
      </ResponsiveSheet>,
    )

    const dialog = page.getByRole("dialog", { name: "Snap Points Drawer" })
    await expect.element(dialog).toHaveAttribute("data-edge", "bottom")
    await nextFrames(6)

    const popupEl = document.querySelector(
      '[data-slot="drawer-popup"]',
    ) as HTMLElement
    const overlayEl = document.querySelector(
      '[data-slot="drawer-overlay"]',
    ) as HTMLElement
    expect(popupEl.hasAttribute("data-snap-points")).toBe(true)
    expect(overlayEl.hasAttribute("data-snap-points")).toBe(true)
    expect(
      Number.parseFloat(getComputedStyle(popupEl).paddingBottom),
    ).toBeGreaterThan(0)
    expect(warnSpy).not.toHaveBeenCalled()

    // Resize to right edge -> snapPoints suspend cleanly
    await page.viewport(1024, 768)
    await expect.element(dialog).toHaveAttribute("data-edge", "right")
    await nextFrames(6)

    expect(popupEl.hasAttribute("data-snap-points")).toBe(false)
    expect(overlayEl.hasAttribute("data-snap-points")).toBe(false)
    expect(Number.parseFloat(getComputedStyle(popupEl).paddingBottom)).toBe(0)
    expect(
      getComputedStyle(popupEl)
        .getPropertyValue("--drawer-snap-point-offset")
        .trim(),
    ).toBe("0px")
    // Wait for the 450ms CSS transform transition from bottom snap offset to settle at top=0
    await expect
      .poll(() => popupEl.getBoundingClientRect().top)
      .toBeLessThanOrEqual(2)
    await expect
      .poll(() => popupEl.getBoundingClientRect().height)
      .toBeGreaterThanOrEqual(760)
    expect(warnSpy).not.toHaveBeenCalled()

    // Resize back to bottom -> snapPoints re-engage cleanly
    await page.viewport(390, 844)
    await expect.element(dialog).toHaveAttribute("data-edge", "bottom")
    await nextFrames(6)

    expect(popupEl.hasAttribute("data-snap-points")).toBe(true)
    expect(overlayEl.hasAttribute("data-snap-points")).toBe(true)
    expect(
      Number.parseFloat(getComputedStyle(popupEl).paddingBottom),
    ).toBeGreaterThan(0)
    expect(warnSpy).not.toHaveBeenCalled()
    expect(errorSpy).not.toHaveBeenCalled()

    await morphView.unmount()

    // Horizontal-only Drawer with snapPoints emits a one-time dev warning
    await page.viewport(390, 844)
    await render(
      <ResponsiveSheet
        defaultOpen
        responsive={{
          base: { surface: "drawer", edge: "left" },
          md: { surface: "drawer", edge: "right" },
        }}
        drawerProps={{ snapPoints: [0.5, 1] }}
      >
        <ResponsiveSheetContent>
          <ResponsiveSheetHeader>
            <ResponsiveSheetTitle>Horizontal Only Drawer</ResponsiveSheetTitle>
          </ResponsiveSheetHeader>
        </ResponsiveSheetContent>
      </ResponsiveSheet>,
    )

    await nextFrames(4)
    const snapWarnings = warnSpy.mock.calls.filter(([msg]) =>
      String(msg).includes("snapPoints"),
    )
    expect(snapWarnings).toHaveLength(1)
    expect(
      document
        .querySelector('[data-slot="drawer-popup"]')
        ?.hasAttribute("data-snap-points"),
    ).toBe(false)

    // Resizing across md does not re-emit warning
    await page.viewport(1024, 768)
    await nextFrames(4)
    expect(
      warnSpy.mock.calls.filter(([msg]) => String(msg).includes("snapPoints")),
    ).toHaveLength(1)
  })

  it("morphs Sheet ↔ Sheet (bottom ↔ right) in place with zero DOM unmount and updated data-side and geometry", async () => {
    await page.viewport(390, 844)

    await render(
      <ResponsiveSheet
        defaultOpen
        responsive={{
          base: { surface: "sheet", edge: "bottom" },
          md: { surface: "sheet", edge: "right" },
        }}
      >
        <ResponsiveSheetContent>
          <ResponsiveSheetHeader>
            <ResponsiveSheetTitle>Morphing Sheet</ResponsiveSheetTitle>
            <ResponsiveSheetDescription>
              Updates side in place without unmounting.
            </ResponsiveSheetDescription>
          </ResponsiveSheetHeader>
          <ResponsiveSheetBody>
            <input
              data-testid="sheet-morph-input"
              aria-label="Sheet draft"
              defaultValue=""
            />
          </ResponsiveSheetBody>
        </ResponsiveSheetContent>
      </ResponsiveSheet>,
    )

    const sheet = page.getByRole("dialog", { name: "Morphing Sheet" })
    await expect.element(sheet).toBeVisible()
    await expect.element(sheet).toHaveAttribute("data-slot", "sheet-content")
    await expect.element(sheet).toHaveAttribute("data-surface", "sheet")
    await expect.element(sheet).toHaveAttribute("data-edge", "bottom")
    await expect.element(sheet).toHaveAttribute("data-side", "bottom")

    const sheetEl = document.querySelector(
      '[data-slot="sheet-content"]',
    ) as HTMLElement
    const bottomRect = sheetEl.getBoundingClientRect()
    expect(Math.abs(bottomRect.bottom - 844)).toBeLessThanOrEqual(2)
    expect(Math.abs(bottomRect.width - 390)).toBeLessThanOrEqual(2)

    const inputBefore = document.querySelector(
      '[data-testid="sheet-morph-input"]',
    ) as HTMLInputElement | null
    expect(inputBefore).not.toBeNull()
    await page.getByTestId("sheet-morph-input").fill("Sheet value preserved")

    // Resize to md+ -> bottom Sheet morphs to right Sheet with zero unmount
    await page.viewport(1024, 768)
    await expect.element(sheet).toHaveAttribute("data-edge", "right")
    await expect.element(sheet).toHaveAttribute("data-side", "right")
    await nextFrames(6)

    const inputAfter = document.querySelector(
      '[data-testid="sheet-morph-input"]',
    ) as HTMLInputElement | null
    expect(inputAfter).toBe(inputBefore)
    expect(inputAfter?.value).toBe("Sheet value preserved")

    await expect
      .poll(() => Math.abs(sheetEl.getBoundingClientRect().right - 1024))
      .toBeLessThanOrEqual(2)
    await expect
      .poll(() => sheetEl.getBoundingClientRect().height)
      .toBeGreaterThanOrEqual(760)
    expect(sheetEl.getBoundingClientRect().width).toBeLessThan(1024)
  })

  it("swaps Sheet ↔ Drawer on default responsive='md', preserves open, restores finalFocus, honors scalar showCloseButton defaults/overrides, and passes axe", async () => {
    await page.viewport(1024, 768)

    function ShowCloseButtonHarness({
      showCloseButton,
    }: {
      readonly showCloseButton?: boolean
    }) {
      return (
        <ResponsiveSheet>
          <ResponsiveSheetTrigger render={<Button variant="outline" />}>
            Open details
          </ResponsiveSheetTrigger>
          <ResponsiveSheetContent showCloseButton={showCloseButton}>
            <ResponsiveSheetHeader>
              <ResponsiveSheetTitle>Inspector</ResponsiveSheetTitle>
              <ResponsiveSheetDescription>
                Inspect selected resource.
              </ResponsiveSheetDescription>
            </ResponsiveSheetHeader>
            <ResponsiveSheetBody>
              <p>Resource details body.</p>
            </ResponsiveSheetBody>
            <ResponsiveSheetFooter>
              <ResponsiveSheetClose render={<Button variant="outline" />}>
                Dismiss
              </ResponsiveSheetClose>
            </ResponsiveSheetFooter>
          </ResponsiveSheetContent>
        </ResponsiveSheet>
      )
    }

    // 1. Default showCloseButton (undefined -> sheet: true, drawer: false)
    const defaultView = await render(<ShowCloseButtonHarness />)
    const trigger = page.getByRole("button", { name: "Open details" })
    await trigger.click()

    const dialog = page.getByRole("dialog", { name: "Inspector" })
    await expect.element(dialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(dialog).toHaveAttribute("data-edge", "right")
    await expect
      .element(page.getByRole("button", { name: "Close" }))
      .toBeVisible()
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(1)
    expect(document.querySelectorAll('[data-slot="drawer-popup"]').length).toBe(
      0,
    )

    const sheetAxe = await runAxe(document.body)
    expect(sheetAxe.violations).toEqual([])

    // Swap Sheet -> Drawer while open
    await page.viewport(390, 844)
    await expect.element(dialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(dialog).toHaveAttribute("data-edge", "bottom")
    expect(document.querySelectorAll('[data-slot="drawer-popup"]').length).toBe(
      1,
    )
    expect(
      document.querySelectorAll('[data-slot="sheet-content"]').length,
    ).toBe(0)
    await expect
      .element(page.getByRole("button", { name: "Close" }))
      .not.toBeInTheDocument()

    const drawerAxe = await runAxe(document.body)
    expect(drawerAxe.violations).toEqual([])

    // Escape closes and restores focus to trigger via triggerRef finalFocus
    await userEvent.keyboard("{Escape}")
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()

    // Re-open on Drawer -> swap Drawer -> Sheet -> dismiss via Close button -> focus returns to trigger
    await trigger.click()
    await expect.element(dialog).toHaveAttribute("data-surface", "drawer")

    await page.viewport(1024, 768)
    await expect.element(dialog).toHaveAttribute("data-surface", "sheet")

    await page.getByRole("button", { name: "Close" }).click()
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()

    await defaultView.unmount()

    // 2. Explicit showCloseButton={true} -> close button on BOTH Sheet and Drawer
    await page.viewport(390, 844)
    const explicitTrueView = await render(
      <ShowCloseButtonHarness showCloseButton={true} />,
    )
    await page.getByRole("button", { name: "Open details" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Inspector" }))
      .toHaveAttribute("data-surface", "drawer")

    const drawerCloseBtn = page.getByRole("button", { name: "Close" })
    await expect.element(drawerCloseBtn).toBeVisible()

    const explicitTrueDrawerAxe = await runAxe(document.body)
    expect(explicitTrueDrawerAxe.violations).toEqual([])

    await drawerCloseBtn.click()
    await expect
      .element(page.getByRole("dialog", { name: "Inspector" }))
      .not.toBeInTheDocument()

    await explicitTrueView.unmount()

    // 3. Explicit showCloseButton={false} -> hidden on BOTH Sheet and Drawer
    await page.viewport(1024, 768)
    await render(<ShowCloseButtonHarness showCloseButton={false} />)
    await page.getByRole("button", { name: "Open details" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Inspector" }))
      .toHaveAttribute("data-surface", "sheet")
    await expect
      .element(page.getByRole("button", { name: "Close" }))
      .not.toBeInTheDocument()
  })

  it("supports per-Surface modal, disablePointerDismissal (+ overrides), structured/unstructured scroll, and bottom-Drawer keyboard inset clearance", async () => {
    await page.viewport(1024, 768)

    function ModalAndScrollHarness({
      structured,
      overrideSheetPointerDismissal = false,
    }: {
      readonly structured: boolean
      readonly overrideSheetPointerDismissal?: boolean
    }) {
      const [bgClicks, setBgClicks] = useState(0)
      return (
        <div>
          <Button type="button" onClick={() => setBgClicks((n) => n + 1)}>
            Background action ({bgClicks})
          </Button>
          <ResponsiveSheet
            defaultOpen
            modal={{ sheet: false, drawer: true }}
            disablePointerDismissal
            sheetProps={
              overrideSheetPointerDismissal
                ? { disablePointerDismissal: false }
                : undefined
            }
          >
            <ResponsiveSheetContent>
              <ResponsiveSheetHeader>
                <ResponsiveSheetTitle>Scrollable Panel</ResponsiveSheetTitle>
                <ResponsiveSheetDescription>
                  Tests modal map, pointer dismissal, and scrolling.
                </ResponsiveSheetDescription>
              </ResponsiveSheetHeader>
              {structured ? (
                <ResponsiveSheetBody data-testid="structured-sheet-body">
                  <div style={{ height: "1200px" }}>Tall structured body</div>
                </ResponsiveSheetBody>
              ) : (
                <div style={{ height: "1200px" }}>
                  Tall unstructured drop-in content
                </div>
              )}
            </ResponsiveSheetContent>
          </ResponsiveSheet>
        </div>
      )
    }

    // 1. Structured body + non-modal Sheet with disablePointerDismissal
    const structuredView = await render(<ModalAndScrollHarness structured />)
    const panel = page.getByRole("dialog", { name: "Scrollable Panel" })
    await expect.element(panel).toHaveAttribute("data-surface", "sheet")
    const hiddenSheetOverlay = document.querySelector<HTMLElement>(
      '[data-slot="sheet-overlay"]',
    )
    expect(hiddenSheetOverlay).not.toBeNull()
    expect(getComputedStyle(hiddenSheetOverlay!).display).toBe("none")

    // Background button is interactive AND Sheet stays open because disablePointerDismissal=true
    await page.getByRole("button", { name: "Background action (0)" }).click()
    await expect
      .element(page.getByRole("button", { name: "Background action (1)" }))
      .toBeVisible()
    await expect.element(panel).toBeVisible()

    const sheetBody = document.querySelector(
      '[data-testid="structured-sheet-body"]',
    ) as HTMLElement
    const sheetInner = document.querySelector(
      '[data-slot="responsive-sheet-inner"]',
    ) as HTMLElement
    expect(getComputedStyle(sheetBody).overflowY).toBe("auto")
    expect(getComputedStyle(sheetBody).overscrollBehaviorY).toBe("contain")
    expect(getComputedStyle(sheetInner).overflowY).toBe("visible")

    // Swap to Drawer (< md) -> modal=true renders DrawerOverlay; structured body scrolls + bottom keyboard clearance works
    await page.viewport(390, 844)
    await expect.element(panel).toHaveAttribute("data-surface", "drawer")
    await expect.element(panel).toHaveAttribute("data-edge", "bottom")
    expect(
      document.querySelector('[data-slot="drawer-overlay"]'),
    ).not.toBeNull()

    const drawerBody = document.querySelector(
      '[data-testid="structured-sheet-body"]',
    ) as HTMLElement
    const drawerInner = document.querySelector(
      '[data-slot="responsive-sheet-inner"]',
    ) as HTMLElement
    const drawerViewport = document.querySelector(
      '[data-slot="drawer-viewport"]',
    ) as HTMLElement

    expect(getComputedStyle(drawerBody).overflowY).toBe("auto")
    expect(getComputedStyle(drawerBody).overscrollBehaviorY).toBe("contain")
    expect(getComputedStyle(drawerInner).overflowY).toBe("visible")

    drawerViewport.style.setProperty("--drawer-keyboard-inset", "140px")
    expect(getComputedStyle(drawerInner).paddingBottom).toBe("140px")

    await structuredView.unmount()

    // 2. Unstructured drop-in content + sheetProps disablePointerDismissal override
    await page.viewport(1024, 768)
    const unstructuredView = await render(
      <ModalAndScrollHarness
        structured={false}
        overrideSheetPointerDismissal
      />,
    )
    const unstructuredPanel = page.getByRole("dialog", {
      name: "Scrollable Panel",
    })
    await expect
      .element(unstructuredPanel)
      .toHaveAttribute("data-surface", "sheet")

    const unstructuredSheetInner = document.querySelector(
      '[data-slot="responsive-sheet-inner"]',
    ) as HTMLElement
    expect(getComputedStyle(unstructuredSheetInner).overflowY).toBe("auto")
    expect(getComputedStyle(unstructuredSheetInner).overscrollBehaviorY).toBe(
      "contain",
    )

    // sheetProps={{ disablePointerDismissal: false }} overrides root disablePointerDismissal=true
    await page.getByRole("button", { name: "Background action (0)" }).click()
    await expect.element(unstructuredPanel).not.toBeInTheDocument()

    await unstructuredView.unmount()

    // Unstructured Drawer drop-in scrolling
    await page.viewport(390, 844)
    await render(<ModalAndScrollHarness structured={false} />)
    await expect
      .element(page.getByRole("dialog", { name: "Scrollable Panel" }))
      .toHaveAttribute("data-surface", "drawer")
    const unstructuredDrawerInner = document.querySelector(
      '[data-slot="responsive-sheet-inner"]',
    ) as HTMLElement
    expect(getComputedStyle(unstructuredDrawerInner).overflowY).toBe("auto")
    expect(getComputedStyle(unstructuredDrawerInner).overscrollBehaviorY).toBe(
      "contain",
    )
  })

  it("supports detached createResponsiveOverlayHandle<Payload>() and onOpenChange eventDetails/cancel veto across Sheet ↔ Drawer swaps", async () => {
    await page.viewport(1024, 768)

    type RecordPayload = { readonly id: string; readonly title: string }
    const handle = createResponsiveOverlayHandle<RecordPayload>()
    let vetoClose = true
    const reasons: string[] = []

    const onOpenChange = (
      nextOpen: boolean,
      details: ResponsiveSheetChangeEventDetails,
    ) => {
      reasons.push(`${nextOpen ? "open" : "close"}:${details.reason}`)
      if (!nextOpen && vetoClose) {
        details.cancel()
      }
    }

    await render(
      <div>
        <ResponsiveSheetTrigger
          handle={handle}
          id="item-1"
          payload={{ id: "1", title: "Invoice #1042" }}
          render={<Button variant="outline" />}
        >
          Inspect #1042
        </ResponsiveSheetTrigger>
        <ResponsiveSheetTrigger
          handle={handle}
          id="item-2"
          payload={{ id: "2", title: "Invoice #1099" }}
          render={<Button variant="outline" />}
        >
          Inspect #1099
        </ResponsiveSheetTrigger>
        <Button
          type="button"
          onClick={() =>
            handle.openWithPayload({ id: "direct", title: "Direct Summary" })
          }
        >
          Open Direct
        </Button>

        <ResponsiveSheet handle={handle} onOpenChange={onOpenChange}>
          {({ payload }) => (
            <ResponsiveSheetContent>
              <ResponsiveSheetHeader>
                <ResponsiveSheetTitle>
                  {payload ? payload.title : "Empty"}
                </ResponsiveSheetTitle>
                <ResponsiveSheetDescription>
                  Detached sheet record view.
                </ResponsiveSheetDescription>
              </ResponsiveSheetHeader>
              <ResponsiveSheetBody>
                <p data-testid="sheet-payload-id">{payload?.id ?? "none"}</p>
              </ResponsiveSheetBody>
            </ResponsiveSheetContent>
          )}
        </ResponsiveSheet>
      </div>,
    )

    // 1. Click detached trigger #1 on Sheet -> swap to Drawer -> payload survives
    const trigger1 = page.getByRole("button", { name: "Inspect #1042" })
    await trigger1.click()

    const dialog1 = page.getByRole("dialog", { name: "Invoice #1042" })
    await expect.element(dialog1).toHaveAttribute("data-surface", "sheet")
    await expect
      .element(page.getByTestId("sheet-payload-id"))
      .toHaveTextContent("1")

    await page.viewport(390, 844)
    await expect.element(dialog1).toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByTestId("sheet-payload-id"))
      .toHaveTextContent("1")

    // Veto Escape dismissal via details.cancel()
    await userEvent.keyboard("{Escape}")
    await nextFrames(3)
    await expect.element(dialog1).toBeVisible()
    expect(reasons).toContain("close:escape-key")

    // Allow dismissal -> closes and returns focus to detached trigger #1
    vetoClose = false
    await userEvent.keyboard("{Escape}")
    await expect.element(dialog1).not.toBeInTheDocument()
    await expect.element(trigger1).toHaveFocus()

    // 2. openWithPayload opens without trigger and survives Drawer -> Sheet swap
    await page.getByRole("button", { name: "Open Direct" }).click()
    const directDialog = page.getByRole("dialog", { name: "Direct Summary" })
    await expect.element(directDialog).toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByTestId("sheet-payload-id"))
      .toHaveTextContent("direct")

    await page.viewport(1024, 768)
    await expect.element(directDialog).toHaveAttribute("data-surface", "sheet")
    await expect
      .element(page.getByTestId("sheet-payload-id"))
      .toHaveTextContent("direct")

    handle.close()
    await expect.element(directDialog).not.toBeInTheDocument()
  })

  it("preserves 16px Drawer header-to-body and footerless bottom spacing, Sheet last:pb-4 breathing room, and unclipped Footer under consumer snapPoints", async () => {
    // 1. Drawer with Header, without Footer -> 0px inner gap, 16px top & bottom body padding
    await page.viewport(390, 844)
    const headerNoFooterView = await render(
      <ResponsiveSheet defaultOpen>
        <ResponsiveSheetContent>
          <ResponsiveSheetHeader data-testid="sheet-drawer-header">
            <ResponsiveSheetTitle>Footerless Drawer</ResponsiveSheetTitle>
            <ResponsiveSheetDescription>
              Verifies header-to-body and bottom breathing room.
            </ResponsiveSheetDescription>
          </ResponsiveSheetHeader>
          <ResponsiveSheetBody data-testid="sheet-drawer-body">
            <p data-testid="sheet-drawer-body-text">Body content</p>
          </ResponsiveSheetBody>
        </ResponsiveSheetContent>
      </ResponsiveSheet>,
    )
    try {
      await nextFrames(3)
      const inner = document.querySelector<HTMLElement>(
        '[data-slot="responsive-sheet-inner"]',
      )!
      const header = page
        .getByTestId("sheet-drawer-header")
        .element() as HTMLElement
      const body = page
        .getByTestId("sheet-drawer-body")
        .element() as HTMLElement
      const bodyText = page
        .getByTestId("sheet-drawer-body-text")
        .element() as HTMLElement

      const bodyStyle = getComputedStyle(body)
      expect(parsePx(getComputedStyle(inner).rowGap) || 0).toBe(0)
      expect(parsePx(bodyStyle.paddingTop)).toBe(16)
      expect(parsePx(bodyStyle.paddingBottom)).toBe(16)
      expect(parsePx(bodyStyle.marginTop)).toBe(0)
      expect(parsePx(bodyStyle.marginBottom)).toBe(0)
      expect(
        Math.round(
          bodyText.getBoundingClientRect().top -
            header.getBoundingClientRect().bottom,
        ),
      ).toBe(16)
    } finally {
      await headerNoFooterView.unmount()
    }

    // 2. Drawer without Header and without Footer -> 16px top & bottom body padding
    const bareDrawerView = await render(
      <ResponsiveSheet defaultOpen>
        <ResponsiveSheetContent aria-label="Bare Drawer">
          <ResponsiveSheetBody data-testid="bare-drawer-body">
            <p>Bare body content</p>
          </ResponsiveSheetBody>
        </ResponsiveSheetContent>
      </ResponsiveSheet>,
    )
    try {
      await nextFrames(3)
      const body = page.getByTestId("bare-drawer-body").element() as HTMLElement
      const bodyStyle = getComputedStyle(body)
      expect(parsePx(bodyStyle.paddingTop)).toBe(16)
      expect(parsePx(bodyStyle.paddingBottom)).toBe(16)
    } finally {
      await bareDrawerView.unmount()
    }

    // 3. Drawer with Header + Body + Footer under consumer snapPoints -> unclipped Footer & positive inner body height
    const snapView = await render(
      <ResponsiveSheet
        defaultOpen
        drawerProps={{ snapPoints: [0.3, 0.6, 1], defaultSnapPoint: 0.3 }}
      >
        <ResponsiveSheetContent>
          <ResponsiveSheetHeader>
            <ResponsiveSheetTitle>Snap Sheet Drawer</ResponsiveSheetTitle>
            <ResponsiveSheetDescription>
              Consumer snap points with header, body, and footer.
            </ResponsiveSheetDescription>
          </ResponsiveSheetHeader>
          <ResponsiveSheetBody data-testid="snap-drawer-body">
            <p>Snap body content</p>
          </ResponsiveSheetBody>
          <ResponsiveSheetFooter>
            <ResponsiveSheetClose
              render={<Button variant="outline" data-testid="snap-close-btn" />}
            >
              Done
            </ResponsiveSheetClose>
          </ResponsiveSheetFooter>
        </ResponsiveSheetContent>
      </ResponsiveSheet>,
    )
    try {
      const popup = document.querySelector<HTMLElement>(
        '[data-slot="drawer-popup"]',
      )!
      const drawerContent = document.querySelector<HTMLElement>(
        '[data-slot="drawer-content"]',
      )!
      const body = page.getByTestId("snap-drawer-body").element() as HTMLElement
      const closeBtn = page
        .getByTestId("snap-close-btn")
        .element() as HTMLElement

      await expect
        .poll(() =>
          Math.abs(
            window.innerHeight - popup.getBoundingClientRect().top - 844 * 0.3,
          ),
        )
        .toBeLessThanOrEqual(4)
      await nextFrames(2)

      expect(drawerContent.scrollHeight).toBeLessThanOrEqual(
        drawerContent.clientHeight + 1,
      )
      expect(closeBtn.getBoundingClientRect().bottom).toBeLessThanOrEqual(
        window.innerHeight - 12,
      )
      const bodyStyle = getComputedStyle(body)
      expect(
        body.clientHeight -
          parsePx(bodyStyle.paddingTop) -
          parsePx(bodyStyle.paddingBottom),
      ).toBeGreaterThan(0)
    } finally {
      await snapView.unmount()
    }

    // 4. Desktop Sheet keeps gap-4 and footerless last:pb-4 (16px bottom breathing room)
    await page.viewport(1024, 768)
    const sheetView = await render(
      <ResponsiveSheet defaultOpen>
        <ResponsiveSheetContent>
          <ResponsiveSheetHeader>
            <ResponsiveSheetTitle>Footerless Sheet</ResponsiveSheetTitle>
          </ResponsiveSheetHeader>
          <ResponsiveSheetBody data-testid="footerless-sheet-body">
            <p>Sheet body</p>
          </ResponsiveSheetBody>
        </ResponsiveSheetContent>
      </ResponsiveSheet>,
    )
    try {
      await nextFrames(3)
      const inner = document.querySelector<HTMLElement>(
        '[data-slot="responsive-sheet-inner"]',
      )!
      const body = page
        .getByTestId("footerless-sheet-body")
        .element() as HTMLElement
      const bodyStyle = getComputedStyle(body)
      expect(parsePx(getComputedStyle(inner).rowGap)).toBe(16)
      expect(parsePx(bodyStyle.marginTop)).toBe(-4)
      expect(parsePx(bodyStyle.paddingTop)).toBe(4)
      expect(parsePx(bodyStyle.marginBottom)).toBe(0)
      expect(parsePx(bodyStyle.paddingBottom)).toBe(16)
    } finally {
      await sheetView.unmount()
    }
  })

  it("pads unstructured drop-in content via padUnstructured, provides coarse 44px Footer showCloseButton parity, and supports initialFocus/closeIcon across Sheet and Drawer", async () => {
    await page.viewport(1024, 768)

    function UnstructuredSheetHarness() {
      const inputRef = useRef<HTMLInputElement | null>(null)
      return (
        <ResponsiveSheet defaultOpen>
          <ResponsiveSheetContent
            aria-label="Unstructured Sheet Panel"
            initialFocus={inputRef}
            showCloseButton={{ sheet: true, drawer: true }}
            closeIcon={<span data-sheet-custom-close="">✕</span>}
          >
            <input
              ref={inputRef}
              aria-label="Sheet initial input"
              defaultValue="ok"
            />
            <p>Unstructured drop-in copy</p>
            <ResponsiveSheetFooter showCloseButton />
          </ResponsiveSheetContent>
        </ResponsiveSheet>
      )
    }

    const view = await render(<UnstructuredSheetHarness />)
    const panel = page.getByRole("dialog", {
      name: "Unstructured Sheet Panel",
    })
    await expect.element(panel).toHaveAttribute("data-surface", "sheet")
    await nextFrames(3)

    // 1. initialFocus lands on inputRef & custom closeIcon is wrapped aria-hidden="true"
    await expect
      .element(page.getByLabelText("Sheet initial input"))
      .toHaveFocus()
    const sheetCloseIcon = document.querySelector<HTMLElement>(
      "[data-sheet-custom-close]",
    )!
    expect(sheetCloseIcon.parentElement?.getAttribute("aria-hidden")).toBe(
      "true",
    )

    // 2. Unstructured drop-in children receive 16px horizontal and top padding on Sheet
    const sheetInput = page.getByLabelText("Sheet initial input").element()
    const sheetInputStyle = getComputedStyle(sheetInput)
    expect(parsePx(sheetInputStyle.paddingLeft)).toBe(16)
    expect(parsePx(sheetInputStyle.paddingTop)).toBe(16)

    // 3. Coarse pointer expands Footer showCloseButton to >= 44x44px on Sheet and Drawer
    if (supportsCdp()) {
      await emulateCoarseTouch(1024, 768)
      const sheetFooterClose = document.querySelector<HTMLElement>(
        '[data-slot="sheet-footer"] [data-slot="sheet-close"]',
      )!
      expect(
        sheetFooterClose.getBoundingClientRect().height,
      ).toBeGreaterThanOrEqual(44)
      expect(
        sheetFooterClose.getBoundingClientRect().width,
      ).toBeGreaterThanOrEqual(44)

      await emulateCoarseTouch(390, 844)
      await expect.element(panel).toHaveAttribute("data-surface", "drawer")
      const drawerFooterClose = document.querySelector<HTMLElement>(
        '[data-slot="drawer-footer"] [data-slot="drawer-close"]',
      )!
      expect(
        drawerFooterClose.getBoundingClientRect().height,
      ).toBeGreaterThanOrEqual(44)
      expect(
        drawerFooterClose.getBoundingClientRect().width,
      ).toBeGreaterThanOrEqual(44)
      await resetEmulation()
    } else {
      await page.viewport(390, 844)
      await expect.element(panel).toHaveAttribute("data-surface", "drawer")
    }

    // 4. Unstructured drop-in children also receive 16px padding on Drawer
    const drawerInput = page.getByLabelText("Sheet initial input").element()
    expect(parsePx(getComputedStyle(drawerInput).paddingLeft)).toBe(16)
    expect((await runAxe(document.body)).violations).toEqual([])

    // 5. Footer Close button dismisses Drawer
    const footerClose = document.querySelector<HTMLElement>(
      '[data-slot="drawer-footer"] [data-slot="drawer-close"]',
    )!
    await footerClose.click()
    await expect.element(panel).not.toBeInTheDocument()
    await view.unmount()
  })
})
