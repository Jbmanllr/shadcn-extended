import { createElement, useRef, useState } from "react"
import { Field } from "@base-ui/react/field"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  ResponsiveAlertDialog,
  ResponsiveAlertDialogAction,
  ResponsiveAlertDialogCancel,
  ResponsiveAlertDialogContent,
  ResponsiveAlertDialogDescription,
  ResponsiveAlertDialogFooter,
  ResponsiveAlertDialogHeader,
  ResponsiveAlertDialogMedia,
  ResponsiveAlertDialogTitle,
  ResponsiveAlertDialogTrigger,
  type ResponsiveAlertDialogChangeEventDetails,
  type ResponsiveAlertDialogProps,
} from "@/components/ui/responsive-alert-dialog"
import type { EdgeDirection } from "@/lib/responsive-engine"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"
import { ResponsiveAlertDialogDemo } from "../../../registry/base/examples/overlays/responsive-alert-dialog-demo"
import { runAxe } from "../../setup/axe"

function nextFrames(count = 3): Promise<void> {
  return new Promise((resolve) => {
    let remaining = count
    const step = () => {
      remaining -= 1
      if (remaining <= 0) {
        resolve()
      } else {
        requestAnimationFrame(step)
      }
    }
    requestAnimationFrame(step)
  })
}

async function resetEmulation(): Promise<void> {
  const session = cdp()
  await session.send("Emulation.setEmitTouchEventsForMouse", { enabled: false })
  await session.send("Emulation.setTouchEmulationEnabled", { enabled: false })
  await session.send("Emulation.clearDeviceMetricsOverride")
  await session.send("Emulation.setEmulatedMedia", { features: [] })
}

function getSwipeVector(edge: EdgeDirection): {
  readonly dx: number
  readonly dy: number
} {
  switch (edge) {
    case "bottom":
      return { dx: 0, dy: 240 }
    case "top":
      return { dx: 0, dy: -240 }
    case "left":
      return { dx: -240, dy: 0 }
    case "right":
      return { dx: 240, dy: 0 }
  }
}

function parseCssPxOrNumber(raw: string): number {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return 0
  }
  const parsed = Number.parseFloat(trimmed)
  return Number.isFinite(parsed) ? parsed : 0
}

async function dispatchTouchDrag(
  element: HTMLElement,
  dx: number,
  dy: number,
  onMidDrag?: () => void,
): Promise<void> {
  const rect = element.getBoundingClientRect()
  const startX = Math.round(rect.left + rect.width / 2)
  const startY = Math.round(rect.top + rect.height / 2)

  const session = cdp()
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: startX, y: startY, id: 1 }],
  })

  const steps = 8
  for (let i = 1; i <= steps; i += 1) {
    const x = Math.round(startX + (dx * i) / steps)
    const y = Math.round(startY + (dy * i) / steps)
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y, id: 1 }],
    })
    await nextFrames(1)
    if (i === 4) {
      onMidDrag?.()
    }
  }

  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
  await nextFrames(3)
}

async function dispatchPointerDrag(
  element: HTMLElement,
  dx: number,
  dy: number,
  onMidDrag?: () => void,
): Promise<void> {
  const rect = element.getBoundingClientRect()
  const startX = Math.round(rect.left + rect.width / 2)
  const startY = Math.round(rect.top + rect.height / 2)

  const session = cdp()
  await session.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: startX,
    y: startY,
    button: "left",
    buttons: 1,
    clickCount: 1,
  })

  const steps = 8
  for (let i = 1; i <= steps; i += 1) {
    const x = Math.round(startX + (dx * i) / steps)
    const y = Math.round(startY + (dy * i) / steps)
    await session.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x,
      y,
      button: "left",
      buttons: 1,
    })
    await nextFrames(1)
    if (i === 4) {
      onMidDrag?.()
    }
  }

  await session.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: startX + dx,
    y: startY + dy,
    button: "left",
    buttons: 0,
    clickCount: 1,
  })
  await nextFrames(3)
}

async function dispatchTouchTap(element: HTMLElement): Promise<void> {
  const rect = element.getBoundingClientRect()
  const x = Math.round(rect.left + rect.width / 2)
  const y = Math.round(rect.top + rect.height / 2)

  const session = cdp()
  await session.send("Emulation.setTouchEmulationEnabled", { enabled: true })
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y, id: 1 }],
  })
  await nextFrames(1)
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
  await nextFrames(4)
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("ResponsiveAlertDialog in Playwright Chromium", () => {
  it("omits dismissal opt-out props from public ResponsiveAlertDialogProps type", () => {
    type Keys = keyof ResponsiveAlertDialogProps
    expectTypeOf<"modal">().not.toExtend<Keys>()
    expectTypeOf<"disablePointerDismissal">().not.toExtend<Keys>()
    expectTypeOf<"showCloseButton">().not.toExtend<Keys>()
    expectTypeOf<"drawerProps">().not.toExtend<Keys>()
    expectTypeOf<"sheetProps">().not.toExtend<Keys>()
    expectTypeOf<"snapPoints">().not.toExtend<Keys>()
  })

  it("hydrates SSR renderToString markup on the client with zero console errors or warnings", async () => {
    await page.viewport(1024, 768)
    const errorSpy = vi.spyOn(console, "error")
    const warnSpy = vi.spyOn(console, "warn")

    const tree = createElement(
      ResponsiveAlertDialog,
      null,
      createElement(ResponsiveAlertDialogTrigger, null, "Hydrated delete"),
      createElement(
        ResponsiveAlertDialogContent,
        null,
        createElement(
          ResponsiveAlertDialogHeader,
          null,
          createElement(ResponsiveAlertDialogTitle, null, "Confirm hydration"),
          createElement(
            ResponsiveAlertDialogDescription,
            null,
            "Hydration verification description.",
          ),
        ),
        createElement(
          ResponsiveAlertDialogFooter,
          null,
          createElement(ResponsiveAlertDialogCancel, null, "Cancel"),
          createElement(ResponsiveAlertDialogAction, null, "Delete"),
        ),
      ),
    )

    const ssrHtml = renderToString(tree)
    expect(ssrHtml).toContain('data-slot="alert-dialog-trigger"')
    expect(ssrHtml).toContain('data-surface="alert-dialog"')

    const container = document.createElement("div")
    container.innerHTML = ssrHtml
    document.body.appendChild(container)

    const root = hydrateRoot(container, tree)
    try {
      await nextFrames(4)
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()

      await page.getByRole("button", { name: "Hydrated delete" }).click()
      await expect
        .element(page.getByRole("alertdialog", { name: "Confirm hydration" }))
        .toHaveAttribute("data-surface", "alert-dialog")
    } finally {
      root.unmount()
      container.remove()
    }
  })

  it("enforces alertdialog semantics, layout, chrome lock, and zero axe violations across all 3 Surfaces", async () => {
    await page.viewport(1200, 800)

    await render(
      <div>
        <main data-testid="outside-content">
          <p>Protected workspace content</p>
        </main>
        <ResponsiveAlertDialog
          responsive={{
            base: { surface: "drawer", edge: "bottom" },
            sm: { surface: "sheet", edge: "right" },
            lg: "alert-dialog",
          }}
        >
          <ResponsiveAlertDialogTrigger render={<Button variant="outline" />}>
            Delete workspace
          </ResponsiveAlertDialogTrigger>
          <ResponsiveAlertDialogContent size="sm">
            <ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogMedia data-testid="alert-media">
                <span aria-hidden="true">!</span>
              </ResponsiveAlertDialogMedia>
              <ResponsiveAlertDialogTitle>
                Delete workspace?
              </ResponsiveAlertDialogTitle>
              <ResponsiveAlertDialogDescription>
                All environments and audit logs will be permanently deleted.
              </ResponsiveAlertDialogDescription>
            </ResponsiveAlertDialogHeader>
            <ResponsiveAlertDialogFooter>
              <ResponsiveAlertDialogCancel>Cancel</ResponsiveAlertDialogCancel>
              <ResponsiveAlertDialogAction>
                Delete permanently
              </ResponsiveAlertDialogAction>
            </ResponsiveAlertDialogFooter>
          </ResponsiveAlertDialogContent>
        </ResponsiveAlertDialog>
      </div>,
    )

    const trigger = page.getByRole("button", { name: "Delete workspace" })
    await trigger.click()

    // 1. Native Surface ("alert-dialog")
    const alertDialog = page.getByRole("alertdialog", {
      name: "Delete workspace?",
    })
    await expect.element(alertDialog).toBeVisible()
    await expect
      .element(alertDialog)
      .toHaveAttribute("data-slot", "alert-dialog-content")
    await expect
      .element(alertDialog)
      .toHaveAttribute("data-surface", "alert-dialog")
    await expect.element(alertDialog).toHaveAttribute("data-size", "sm")

    const nativeEl = document.querySelector(
      '[data-slot="alert-dialog-content"]',
    ) as HTMLElement
    expect(nativeEl.getAttribute("size")).toBeNull()
    expect(
      nativeEl.querySelector('[data-slot="responsive-alert-dialog-inner"]'),
    ).toBeNull()
    expect(
      Array.from(nativeEl.children).map((el) => el.getAttribute("data-slot")),
    ).toEqual(["alert-dialog-header", "alert-dialog-footer"])

    const outsideMain = document.querySelector(
      '[data-testid="outside-content"]',
    ) as HTMLElement
    expect(outsideMain.closest('[aria-hidden="true"]')).not.toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])

    // 2. Sheet Surface (sm..lg)
    await page.viewport(720, 800)
    await expect
      .element(alertDialog)
      .toHaveAttribute("data-slot", "sheet-content")
    await expect.element(alertDialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(alertDialog).toHaveAttribute("data-edge", "right")
    await expect.element(alertDialog).toHaveAttribute("data-size", "sm")

    const sheetEl = document.querySelector(
      '[data-slot="sheet-content"]',
    ) as HTMLElement
    expect(sheetEl.getAttribute("size")).toBeNull()
    // Only the Cancel button should have data-slot="sheet-close" — zero corner close X
    const sheetCloses = sheetEl.querySelectorAll('[data-slot="sheet-close"]')
    expect(sheetCloses.length).toBe(1)
    expect(sheetCloses[0]?.textContent).toBe("Cancel")
    expect(outsideMain.closest('[aria-hidden="true"]')).not.toBeNull()

    // Footer flex-col-reverse: Action renders visually above Cancel on Sheet
    const sheetActionRect = page
      .getByRole("button", { name: "Delete permanently" })
      .element()
      .getBoundingClientRect()
    const sheetCancelRect = page
      .getByRole("button", { name: "Cancel" })
      .element()
      .getBoundingClientRect()
    expect(sheetActionRect.top).toBeLessThan(sheetCancelRect.top)
    expect((await runAxe(document.body)).violations).toEqual([])

    // 3. Drawer Surface (< sm)
    await page.viewport(390, 844)
    await expect
      .element(alertDialog)
      .toHaveAttribute("data-slot", "drawer-popup")
    await expect.element(alertDialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(alertDialog).toHaveAttribute("data-edge", "bottom")
    await expect.element(alertDialog).toHaveAttribute("data-size", "sm")
    await expect
      .element(alertDialog)
      .toHaveAttribute("data-base-ui-swipe-ignore", "")

    const drawerEl = document.querySelector(
      '[data-slot="drawer-popup"]',
    ) as HTMLElement
    expect(drawerEl.getAttribute("size")).toBeNull()
    expect(
      document.querySelector('[data-slot="drawer-swipe-handle"]'),
    ).toBeNull()
    expect(outsideMain.closest('[aria-hidden="true"]')).not.toBeNull()

    // Footer flex-col-reverse: Action renders visually above Cancel on Drawer
    const drawerActionRect = page
      .getByRole("button", { name: "Delete permanently" })
      .element()
      .getBoundingClientRect()
    const drawerCancelRect = page
      .getByRole("button", { name: "Cancel" })
      .element()
      .getBoundingClientRect()
    expect(drawerActionRect.top).toBeLessThan(drawerCancelRect.top)

    // Media centered horizontally on vertical Drawer
    const drawerRect = drawerEl.getBoundingClientRect()
    const mediaRect = (
      document.querySelector('[data-testid="alert-media"]') as HTMLElement
    ).getBoundingClientRect()
    const drawerCenterX = drawerRect.left + drawerRect.width / 2
    const mediaCenterX = mediaRect.left + mediaRect.width / 2
    expect(Math.abs(drawerCenterX - mediaCenterX)).toBeLessThanOrEqual(2)
    expect((await runAxe(document.body)).violations).toEqual([])
  })

  it("blocks pointer and touch swipe drags across all 4 Drawer Edge Directions with zero movement, zero swipe progress, zero swipe/ending attributes, and zero onOpenChange calls", async () => {
    const edges: readonly EdgeDirection[] = ["bottom", "top", "left", "right"]

    for (const edge of edges) {
      await page.viewport(390, 844)
      const onOpenChange = vi.fn()

      const view = await render(
        <ResponsiveAlertDialog
          defaultOpen
          onOpenChange={onOpenChange}
          responsive={{ base: { surface: "drawer", edge } }}
        >
          <ResponsiveAlertDialogContent>
            <ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogTitle>
                Locked {edge} drawer
              </ResponsiveAlertDialogTitle>
              <ResponsiveAlertDialogDescription>
                Swiping in any direction must not move or dismiss this dialog.
              </ResponsiveAlertDialogDescription>
            </ResponsiveAlertDialogHeader>
            <ResponsiveAlertDialogFooter>
              <ResponsiveAlertDialogCancel>Cancel</ResponsiveAlertDialogCancel>
              <ResponsiveAlertDialogAction variant="destructive">
                Confirm
              </ResponsiveAlertDialogAction>
            </ResponsiveAlertDialogFooter>
          </ResponsiveAlertDialogContent>
        </ResponsiveAlertDialog>,
      )

      const dialog = page.getByRole("alertdialog", {
        name: `Locked ${edge} drawer`,
      })
      await expect.element(dialog).toBeVisible()
      await expect.element(dialog).toHaveAttribute("data-edge", edge)
      await nextFrames(6)

      const popup = document.querySelector(
        '[data-slot="drawer-popup"]',
      ) as HTMLElement
      const overlay = document.querySelector(
        '[data-slot="drawer-overlay"]',
      ) as HTMLElement
      const titleEl = page
        .getByRole("heading", { name: `Locked ${edge} drawer` })
        .element() as HTMLElement

      const forbiddenAttributesSeen = new Set<string>()
      const observer = new MutationObserver((records) => {
        for (const record of records) {
          if (
            record.type === "attributes" &&
            record.attributeName !== null &&
            (record.attributeName === "data-swiping" ||
              record.attributeName === "data-ending-style" ||
              record.attributeName === "data-swipe-dismiss") &&
            (record.target as Element).hasAttribute(record.attributeName)
          ) {
            forbiddenAttributesSeen.add(record.attributeName)
          }
        }
      })
      observer.observe(popup, { attributes: true })
      if (overlay) {
        observer.observe(overlay, { attributes: true })
      }

      const { dx, dy } = getSwipeVector(edge)
      const assertZeroDragPhysics = () => {
        const popupStyle = getComputedStyle(popup)
        const moveX = parseCssPxOrNumber(
          popupStyle.getPropertyValue("--drawer-swipe-movement-x"),
        )
        const moveY = parseCssPxOrNumber(
          popupStyle.getPropertyValue("--drawer-swipe-movement-y"),
        )
        const progress = parseCssPxOrNumber(
          (overlay ? getComputedStyle(overlay) : popupStyle).getPropertyValue(
            "--drawer-swipe-progress",
          ),
        )
        expect(moveX).toBe(0)
        expect(moveY).toBe(0)
        expect(progress).toBe(0)
        expect(popup.hasAttribute("data-swiping")).toBe(false)
        expect(popup.hasAttribute("data-ending-style")).toBe(false)
        expect(popup.hasAttribute("data-swipe-dismiss")).toBe(false)
      }

      // 1. Touch drag along dismiss direction
      await dispatchTouchDrag(titleEl, dx, dy, assertZeroDragPhysics)
      assertZeroDragPhysics()

      // 2. Pointer (mouse) drag along dismiss direction
      await dispatchPointerDrag(titleEl, dx, dy, assertZeroDragPhysics)
      assertZeroDragPhysics()

      observer.disconnect()

      expect(Array.from(forbiddenAttributesSeen)).toEqual([])
      expect(onOpenChange).not.toHaveBeenCalled()
      await expect.element(dialog).toBeVisible()

      await view.unmount()
    }
  })

  it("blocks backdrop clicks across all 3 Surfaces with zero onOpenChange invocations", async () => {
    const surfaces: ReadonlyArray<{
      readonly label: string
      readonly viewport: readonly [number, number]
      readonly expectedSurface: "alert-dialog" | "drawer" | "sheet"
    }> = [
      {
        label: "alert-dialog",
        viewport: [1200, 800],
        expectedSurface: "alert-dialog",
      },
      { label: "sheet", viewport: [720, 800], expectedSurface: "sheet" },
      { label: "drawer", viewport: [390, 844], expectedSurface: "drawer" },
    ]

    for (const scenario of surfaces) {
      await page.viewport(scenario.viewport[0], scenario.viewport[1])
      const onOpenChange = vi.fn()

      const view = await render(
        <ResponsiveAlertDialog
          defaultOpen
          onOpenChange={onOpenChange}
          responsive={{
            base: { surface: "drawer", edge: "bottom" },
            sm: { surface: "sheet", edge: "right" },
            lg: "alert-dialog",
          }}
        >
          <ResponsiveAlertDialogContent>
            <ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogTitle>
                Backdrop lock ({scenario.label})
              </ResponsiveAlertDialogTitle>
              <ResponsiveAlertDialogDescription>
                Clicking outside must not dismiss.
              </ResponsiveAlertDialogDescription>
            </ResponsiveAlertDialogHeader>
            <ResponsiveAlertDialogFooter>
              <ResponsiveAlertDialogCancel>Cancel</ResponsiveAlertDialogCancel>
              <ResponsiveAlertDialogAction>Confirm</ResponsiveAlertDialogAction>
            </ResponsiveAlertDialogFooter>
          </ResponsiveAlertDialogContent>
        </ResponsiveAlertDialog>,
      )

      const dialog = page.getByRole("alertdialog", {
        name: `Backdrop lock (${scenario.label})`,
      })
      await expect
        .element(dialog)
        .toHaveAttribute("data-surface", scenario.expectedSurface)
      await nextFrames(4)

      // Click top-left backdrop corner far outside the popup on every Surface
      const session = cdp()
      await session.send("Input.dispatchMouseEvent", {
        type: "mousePressed",
        x: 12,
        y: 12,
        button: "left",
        buttons: 1,
        clickCount: 1,
      })
      await session.send("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        x: 12,
        y: 12,
        button: "left",
        buttons: 0,
        clickCount: 1,
      })
      await nextFrames(4)

      expect(onOpenChange).not.toHaveBeenCalled()
      await expect.element(dialog).toBeVisible()

      await view.unmount()
    }
  })

  it("allows Escape by default across all 3 Surfaces and honors details.cancel() veto in both uncontrolled and controlled usage", async () => {
    // 1. Uncontrolled default Escape + details.cancel() veto across all 3 Surfaces
    const viewports: ReadonlyArray<{
      readonly name: string
      readonly width: number
      readonly height: number
      readonly surface: "alert-dialog" | "sheet" | "drawer"
    }> = [
      {
        name: "alert-dialog",
        width: 1200,
        height: 800,
        surface: "alert-dialog",
      },
      { name: "sheet", width: 720, height: 800, surface: "sheet" },
      { name: "drawer", width: 390, height: 844, surface: "drawer" },
    ]

    for (const vp of viewports) {
      await page.viewport(vp.width, vp.height)
      let shouldVeto = true
      const reasons: string[] = []

      const view = await render(
        <ResponsiveAlertDialog
          defaultOpen
          responsive={{ base: "drawer", sm: "sheet", lg: "alert-dialog" }}
          onOpenChange={(
            nextOpen: boolean,
            details: ResponsiveAlertDialogChangeEventDetails,
          ) => {
            reasons.push(`${nextOpen}:${details.reason}`)
            if (!nextOpen && shouldVeto) {
              details.cancel()
            }
          }}
        >
          <ResponsiveAlertDialogContent>
            <ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogTitle>
                Uncontrolled Escape ({vp.name})
              </ResponsiveAlertDialogTitle>
            </ResponsiveAlertDialogHeader>
            <ResponsiveAlertDialogFooter>
              <ResponsiveAlertDialogCancel>Cancel</ResponsiveAlertDialogCancel>
              <ResponsiveAlertDialogAction>Confirm</ResponsiveAlertDialogAction>
            </ResponsiveAlertDialogFooter>
          </ResponsiveAlertDialogContent>
        </ResponsiveAlertDialog>,
      )

      const dialog = page.getByRole("alertdialog", {
        name: `Uncontrolled Escape (${vp.name})`,
      })
      await expect.element(dialog).toHaveAttribute("data-surface", vp.surface)

      // Vetoed Escape keeps dialog open
      await userEvent.keyboard("{Escape}")
      await nextFrames(3)
      expect(reasons).toContain("false:escape-key")
      await expect.element(dialog).toBeVisible()

      // Unvetoed Escape closes cleanly
      shouldVeto = false
      await userEvent.keyboard("{Escape}")
      await expect.element(dialog).not.toBeInTheDocument()

      await view.unmount()
    }

    // 2. Controlled details.cancel() veto
    await page.viewport(390, 844)
    function ControlledEscapeProbe() {
      const [open, setOpen] = useState(true)
      const [locked, setLocked] = useState(true)
      return (
        <div>
          <ResponsiveAlertDialog
            open={open}
            responsive={{ base: "drawer", lg: "alert-dialog" }}
            onOpenChange={(nextOpen, details) => {
              if (!nextOpen && locked) {
                details.cancel()
                return
              }
              setOpen(nextOpen)
            }}
          >
            <ResponsiveAlertDialogContent>
              <ResponsiveAlertDialogHeader>
                <ResponsiveAlertDialogTitle>
                  Controlled Escape
                </ResponsiveAlertDialogTitle>
              </ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogFooter>
                <Button type="button" onClick={() => setLocked(false)}>
                  Unlock
                </Button>
                <ResponsiveAlertDialogCancel>
                  Cancel
                </ResponsiveAlertDialogCancel>
              </ResponsiveAlertDialogFooter>
            </ResponsiveAlertDialogContent>
          </ResponsiveAlertDialog>
        </div>
      )
    }

    const controlledView = await render(<ControlledEscapeProbe />)
    const controlledDialog = page.getByRole("alertdialog", {
      name: "Controlled Escape",
    })
    await expect.element(controlledDialog).toBeVisible()

    await userEvent.keyboard("{Escape}")
    await nextFrames(3)
    await expect.element(controlledDialog).toBeVisible()

    await page.getByRole("button", { name: "Unlock" }).click()
    await userEvent.keyboard("{Escape}")
    await expect.element(controlledDialog).not.toBeInTheDocument()

    await controlledView.unmount()
  })

  it("implements WAI-ARIA initialFocus parity (Cancel on keyboard/mouse, Action fallback, consumer override, popup on touch) and finalFocus return after live Surface swaps", async () => {
    const viewports: ReadonlyArray<{
      readonly name: string
      readonly width: number
      readonly height: number
      readonly surface: "alert-dialog" | "sheet" | "drawer"
    }> = [
      {
        name: "alert-dialog",
        width: 1200,
        height: 800,
        surface: "alert-dialog",
      },
      { name: "sheet", width: 720, height: 800, surface: "sheet" },
      { name: "drawer", width: 390, height: 844, surface: "drawer" },
    ]

    // 1. Mouse click focuses Cancel (even when an input precedes Cancel!) on all 3 Surfaces
    for (const vp of viewports) {
      await page.viewport(vp.width, vp.height)
      const view = await render(
        <ResponsiveAlertDialog
          responsive={{ base: "drawer", sm: "sheet", lg: "alert-dialog" }}
        >
          <ResponsiveAlertDialogTrigger render={<Button variant="outline" />}>
            Open {vp.name}
          </ResponsiveAlertDialogTrigger>
          <ResponsiveAlertDialogContent>
            <ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogTitle>
                Focus parity ({vp.name})
              </ResponsiveAlertDialogTitle>
            </ResponsiveAlertDialogHeader>
            <Input aria-label="Confirmation phrase" />
            <ResponsiveAlertDialogFooter>
              <ResponsiveAlertDialogCancel>Cancel</ResponsiveAlertDialogCancel>
              <ResponsiveAlertDialogAction>Delete</ResponsiveAlertDialogAction>
            </ResponsiveAlertDialogFooter>
          </ResponsiveAlertDialogContent>
        </ResponsiveAlertDialog>,
      )

      await page.getByRole("button", { name: `Open ${vp.name}` }).click()
      await expect
        .element(
          page.getByRole("alertdialog", { name: `Focus parity (${vp.name})` }),
        )
        .toHaveAttribute("data-surface", vp.surface)
      await expect
        .element(page.getByRole("button", { name: "Cancel" }))
        .toHaveFocus()

      await view.unmount()
    }

    // 2. Action fallback when no Cancel is rendered
    for (const vp of viewports) {
      await page.viewport(vp.width, vp.height)
      const view = await render(
        <ResponsiveAlertDialog
          responsive={{ base: "drawer", sm: "sheet", lg: "alert-dialog" }}
        >
          <ResponsiveAlertDialogTrigger render={<Button variant="outline" />}>
            Open action-only {vp.name}
          </ResponsiveAlertDialogTrigger>
          <ResponsiveAlertDialogContent>
            <ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogTitle>
                Action fallback ({vp.name})
              </ResponsiveAlertDialogTitle>
            </ResponsiveAlertDialogHeader>
            <ResponsiveAlertDialogFooter>
              <ResponsiveAlertDialogAction>
                Acknowledge
              </ResponsiveAlertDialogAction>
            </ResponsiveAlertDialogFooter>
          </ResponsiveAlertDialogContent>
        </ResponsiveAlertDialog>,
      )

      await page
        .getByRole("button", { name: `Open action-only ${vp.name}` })
        .click()
      await expect
        .element(page.getByRole("button", { name: "Acknowledge" }))
        .toHaveFocus()

      await view.unmount()
    }

    // 3. Consumer initialFocus wins over default Cancel focus
    await page.viewport(390, 844)
    function CustomInitialFocusProbe() {
      const inputRef = useRef<HTMLInputElement | null>(null)
      return (
        <ResponsiveAlertDialog responsive="md">
          <ResponsiveAlertDialogTrigger render={<Button variant="outline" />}>
            Open custom focus
          </ResponsiveAlertDialogTrigger>
          <ResponsiveAlertDialogContent initialFocus={inputRef}>
            <ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogTitle>
                Custom initialFocus
              </ResponsiveAlertDialogTitle>
            </ResponsiveAlertDialogHeader>
            <Input ref={inputRef} aria-label="Custom focused input" />
            <ResponsiveAlertDialogFooter>
              <ResponsiveAlertDialogCancel>Cancel</ResponsiveAlertDialogCancel>
              <ResponsiveAlertDialogAction>Confirm</ResponsiveAlertDialogAction>
            </ResponsiveAlertDialogFooter>
          </ResponsiveAlertDialogContent>
        </ResponsiveAlertDialog>
      )
    }

    const customFocusView = await render(<CustomInitialFocusProbe />)
    await page.getByRole("button", { name: "Open custom focus" }).click()
    await expect
      .element(page.getByRole("textbox", { name: "Custom focused input" }))
      .toHaveFocus()
    await customFocusView.unmount()

    // 4. Touch opening focuses the popup container across all 3 Surfaces
    for (const vp of viewports) {
      await resetEmulation()
      await page.viewport(vp.width, vp.height)
      const view = await render(
        <ResponsiveAlertDialog
          responsive={{ base: "drawer", sm: "sheet", lg: "alert-dialog" }}
        >
          <ResponsiveAlertDialogTrigger render={<Button variant="outline" />}>
            Tap {vp.name}
          </ResponsiveAlertDialogTrigger>
          <ResponsiveAlertDialogContent>
            <ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogTitle>
                Touch focus ({vp.name})
              </ResponsiveAlertDialogTitle>
            </ResponsiveAlertDialogHeader>
            <Input aria-label="Should not auto-focus on touch" />
            <ResponsiveAlertDialogFooter>
              <ResponsiveAlertDialogCancel>Cancel</ResponsiveAlertDialogCancel>
              <ResponsiveAlertDialogAction>Delete</ResponsiveAlertDialogAction>
            </ResponsiveAlertDialogFooter>
          </ResponsiveAlertDialogContent>
        </ResponsiveAlertDialog>,
      )

      const triggerEl = page
        .getByRole("button", { name: `Tap ${vp.name}` })
        .element() as HTMLElement
      await dispatchTouchTap(triggerEl)

      const dialog = page.getByRole("alertdialog", {
        name: `Touch focus (${vp.name})`,
      })
      await expect.element(dialog).toHaveAttribute("data-surface", vp.surface)
      await expect.element(dialog).toHaveFocus()

      await view.unmount()
    }
    await resetEmulation()

    // 5. finalFocus returns to trigger after live Surface swaps
    await page.viewport(1200, 800)
    await render(
      <ResponsiveAlertDialog
        responsive={{ base: "drawer", sm: "sheet", lg: "alert-dialog" }}
      >
        <ResponsiveAlertDialogTrigger render={<Button variant="outline" />}>
          Swap focus trigger
        </ResponsiveAlertDialogTrigger>
        <ResponsiveAlertDialogContent>
          <ResponsiveAlertDialogHeader>
            <ResponsiveAlertDialogTitle>
              Swap focus dialog
            </ResponsiveAlertDialogTitle>
          </ResponsiveAlertDialogHeader>
          <ResponsiveAlertDialogFooter>
            <ResponsiveAlertDialogCancel>Cancel</ResponsiveAlertDialogCancel>
            <ResponsiveAlertDialogAction>Delete</ResponsiveAlertDialogAction>
          </ResponsiveAlertDialogFooter>
        </ResponsiveAlertDialogContent>
      </ResponsiveAlertDialog>,
    )

    const swapTrigger = page.getByRole("button", { name: "Swap focus trigger" })
    await swapTrigger.click()
    const swapDialog = page.getByRole("alertdialog", {
      name: "Swap focus dialog",
    })
    await expect
      .element(swapDialog)
      .toHaveAttribute("data-surface", "alert-dialog")

    await page.viewport(720, 800)
    await expect.element(swapDialog).toHaveAttribute("data-surface", "sheet")

    await page.viewport(390, 844)
    await expect.element(swapDialog).toHaveAttribute("data-surface", "drawer")

    await userEvent.keyboard("{Escape}")
    await expect.element(swapDialog).not.toBeInTheDocument()
    await expect.element(swapTrigger).toHaveFocus()
  })

  it("wraps DrawerContent in VirtualKeyboardProvider with scrollable inner overflow and CSS-gated bottom safe-area + --drawer-keyboard-inset clearance", async () => {
    await page.viewport(390, 844)

    await render(
      <ResponsiveAlertDialog
        defaultOpen
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          sm: { surface: "drawer", edge: "right" },
        }}
      >
        <ResponsiveAlertDialogContent>
          <ResponsiveAlertDialogHeader>
            <ResponsiveAlertDialogTitle>
              Confirm deletion
            </ResponsiveAlertDialogTitle>
            <ResponsiveAlertDialogDescription>
              Type DELETE below to confirm.
            </ResponsiveAlertDialogDescription>
          </ResponsiveAlertDialogHeader>
          <Field.Root className="flex flex-col gap-1.5">
            <Field.Label>Confirmation text</Field.Label>
            <Input placeholder="DELETE" />
          </Field.Root>
          <ResponsiveAlertDialogFooter>
            <ResponsiveAlertDialogCancel>Cancel</ResponsiveAlertDialogCancel>
            <ResponsiveAlertDialogAction variant="destructive">
              Delete
            </ResponsiveAlertDialogAction>
          </ResponsiveAlertDialogFooter>
        </ResponsiveAlertDialogContent>
      </ResponsiveAlertDialog>,
    )

    const dialog = page.getByRole("alertdialog", { name: "Confirm deletion" })
    await expect.element(dialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(dialog).toHaveAttribute("data-edge", "bottom")

    const inner = document.querySelector(
      '[data-slot="responsive-alert-dialog-inner"]',
    ) as HTMLElement
    const viewport = document.querySelector(
      '[data-slot="drawer-viewport"]',
    ) as HTMLElement

    expect(getComputedStyle(inner).overflowY).toBe("auto")
    expect(getComputedStyle(inner).overscrollBehaviorY).toBe("contain")

    // Bottom Drawer applies --drawer-keyboard-inset clearance
    viewport.style.setProperty("--drawer-keyboard-inset", "120px")
    expect(getComputedStyle(inner).paddingBottom).toBe("120px")

    // Switching to right Drawer gates bottom clearance off while keeping identical tree depth
    await page.viewport(680, 844)
    await expect.element(dialog).toHaveAttribute("data-edge", "right")
    expect(getComputedStyle(inner).paddingBottom).toBe("0px")
  })

  it("supports detached handle across multi-row triggers and live Surface swaps", async () => {
    await page.viewport(1200, 800)

    type RowPayload = { readonly id: string; readonly name: string }
    const handle = createResponsiveOverlayHandle<RowPayload>()
    const onDelete = vi.fn()

    await render(
      <div>
        <ResponsiveAlertDialogTrigger
          handle={handle}
          id="row-alpha"
          payload={{ id: "alpha", name: "Alpha Cluster" }}
          render={<Button variant="outline" />}
        >
          Delete Alpha
        </ResponsiveAlertDialogTrigger>
        <ResponsiveAlertDialogTrigger
          handle={handle}
          id="row-beta"
          payload={{ id: "beta", name: "Beta Cluster" }}
          render={<Button variant="outline" />}
        >
          Delete Beta
        </ResponsiveAlertDialogTrigger>
        <Button
          type="button"
          onClick={() =>
            handle.openWithPayload({ id: "gamma", name: "Gamma Cluster" })
          }
        >
          Open Gamma Imperatively
        </Button>

        <ResponsiveAlertDialog
          handle={handle}
          responsive={{ base: "drawer", sm: "sheet", lg: "alert-dialog" }}
        >
          {({ payload }) => (
            <ResponsiveAlertDialogContent>
              <ResponsiveAlertDialogHeader>
                <ResponsiveAlertDialogTitle>
                  Delete {payload?.name ?? "cluster"}?
                </ResponsiveAlertDialogTitle>
                <ResponsiveAlertDialogDescription>
                  Target id: {payload?.id ?? "none"}
                </ResponsiveAlertDialogDescription>
              </ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogFooter>
                <ResponsiveAlertDialogCancel>
                  Cancel
                </ResponsiveAlertDialogCancel>
                <ResponsiveAlertDialogAction
                  onClick={() => onDelete(payload?.id)}
                >
                  Confirm delete
                </ResponsiveAlertDialogAction>
              </ResponsiveAlertDialogFooter>
            </ResponsiveAlertDialogContent>
          )}
        </ResponsiveAlertDialog>
      </div>,
    )

    // 1. Trigger row-alpha on alert-dialog -> swap to sheet -> swap to drawer -> Action does NOT auto-close -> Cancel closes & returns focus
    const alphaTrigger = page.getByRole("button", { name: "Delete Alpha" })
    await alphaTrigger.click()

    const alphaDialog = page.getByRole("alertdialog", {
      name: "Delete Alpha Cluster?",
    })
    await expect
      .element(alphaDialog)
      .toHaveAttribute("data-surface", "alert-dialog")
    await expect.element(page.getByText("Target id: alpha")).toBeVisible()

    await page.viewport(720, 800)
    await expect.element(alphaDialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(page.getByText("Target id: alpha")).toBeVisible()

    await page.viewport(390, 844)
    await expect.element(alphaDialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(page.getByText("Target id: alpha")).toBeVisible()

    // Action does NOT auto-close
    await page.getByRole("button", { name: "Confirm delete" }).click()
    await nextFrames(3)
    expect(onDelete).toHaveBeenCalledWith("alpha")
    await expect.element(alphaDialog).toBeVisible()

    // Cancel closes cleanly and returns focus to alpha trigger
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect.element(alphaDialog).not.toBeInTheDocument()
    await expect.element(alphaTrigger).toHaveFocus()

    // 2. Imperative open(triggerId) on Drawer -> swap to alert-dialog
    handle.open("row-beta")
    const betaDialog = page.getByRole("alertdialog", {
      name: "Delete Beta Cluster?",
    })
    await expect.element(betaDialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(page.getByText("Target id: beta")).toBeVisible()

    await page.viewport(1200, 800)
    await expect
      .element(betaDialog)
      .toHaveAttribute("data-surface", "alert-dialog")
    await expect.element(page.getByText("Target id: beta")).toBeVisible()

    handle.close()
    await expect.element(betaDialog).not.toBeInTheDocument()

    // 3. openWithPayload survives swap across Surfaces
    await page.getByRole("button", { name: "Open Gamma Imperatively" }).click()
    const gammaDialog = page.getByRole("alertdialog", {
      name: "Delete Gamma Cluster?",
    })
    await expect
      .element(gammaDialog)
      .toHaveAttribute("data-surface", "alert-dialog")

    await page.viewport(720, 800)
    await expect.element(gammaDialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(page.getByText("Target id: gamma")).toBeVisible()

    await page.getByRole("button", { name: "Cancel" }).click()
    await expect.element(gammaDialog).not.toBeInTheDocument()
  })

  it("renders ResponsiveAlertDialogDemo across all 3 scenarios with zero axe violations", async () => {
    await page.viewport(1200, 800)
    await render(<ResponsiveAlertDialogDemo />)

    // 1. Destructive async confirmation + Cancel focus parity
    await page.getByRole("button", { name: "Delete project" }).click()
    const deleteDialog = page.getByRole("alertdialog", {
      name: "Delete project?",
    })
    await expect
      .element(deleteDialog)
      .toHaveAttribute("data-surface", "alert-dialog")
    await expect
      .element(page.getByRole("button", { name: "Cancel" }))
      .toHaveFocus()
    expect((await runAxe(document.body)).violations).toEqual([])

    await page.getByRole("button", { name: "Confirm delete" }).click()
    await expect
      .element(page.getByRole("button", { name: "Deleting..." }))
      .toBeDisabled()
    await expect.element(deleteDialog).not.toBeInTheDocument()
    await expect
      .element(page.getByTestId("demo-status"))
      .toHaveTextContent("Project deleted.")

    // 2. Typed-confirmation input on bottom Drawer
    await page.viewport(390, 844)
    await page.getByRole("button", { name: "Purge environment" }).click()
    const purgeDialog = page.getByRole("alertdialog", {
      name: "Purge production environment?",
    })
    await expect.element(purgeDialog).toHaveAttribute("data-surface", "drawer")
    expect((await runAxe(document.body)).violations).toEqual([])

    const purgeAction = page.getByRole("button", { name: "Purge now" })
    await expect.element(purgeAction).toBeDisabled()
    const phraseInput = page.getByRole("textbox", {
      name: "Confirmation phrase",
    })
    await userEvent.fill(phraseInput, "DELETE")
    await expect.element(purgeAction).toBeEnabled()
    await purgeAction.click()
    await expect.element(purgeDialog).not.toBeInTheDocument()
    await expect
      .element(page.getByTestId("demo-status"))
      .toHaveTextContent("Production environment purged.")

    // 3. Detached multi-row table trigger surviving live Surface swap (drawer -> sheet -> alert-dialog)
    await page.getByRole("button", { name: "Revoke Staging API key" }).click()
    const revokeDialog = page.getByRole("alertdialog", {
      name: "Revoke Staging API key?",
    })
    await expect.element(revokeDialog).toHaveAttribute("data-surface", "drawer")

    await page.viewport(720, 800)
    await expect.element(revokeDialog).toHaveAttribute("data-surface", "sheet")
    expect((await runAxe(document.body)).violations).toEqual([])

    await page.viewport(1200, 800)
    await expect
      .element(revokeDialog)
      .toHaveAttribute("data-surface", "alert-dialog")
    await page.getByRole("button", { name: "Revoke key" }).click()
    await expect.element(revokeDialog).not.toBeInTheDocument()
    await expect
      .element(page.getByRole("button", { name: "Revoke Staging API key" }))
      .not.toBeInTheDocument()
    await expect
      .element(page.getByTestId("demo-status"))
      .toHaveTextContent("Revoked Staging API key.")
  })
})
