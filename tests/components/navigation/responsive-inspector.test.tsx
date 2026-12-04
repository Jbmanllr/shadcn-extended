import { createRef, useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { ResponsiveInspectorDemo } from "../../../registry/base/examples/navigation/responsive-inspector-demo"
import { Button } from "@/components/ui/button"
import {
  ResponsiveInspector,
  ResponsiveInspectorBody,
  ResponsiveInspectorClose,
  ResponsiveInspectorContent,
  ResponsiveInspectorDescription,
  ResponsiveInspectorFooter,
  ResponsiveInspectorHeader,
  ResponsiveInspectorTitle,
  ResponsiveInspectorTrigger,
  useResponsiveInspector,
  type InspectorDismissBehavior,
  type InspectorSnapPoint,
} from "@/components/ui/responsive-inspector"
import {
  useResponsiveOverlay,
  type ResponsiveOverlayPrimitiveActions,
} from "@/components/ui/responsive-overlay"
import { Slider } from "@/components/ui/slider"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"
import { runAxe } from "../../setup/axe"
import {
  dispatchTouchDragFromPoint,
  nextFrames,
} from "../../setup/browser-helpers"

function parseCssPx(raw: string): number {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return 0
  }
  const parsed = Number.parseFloat(trimmed)
  return Number.isFinite(parsed) ? parsed : 0
}

async function dispatchPointerDragFromPoint(
  startX: number,
  startY: number,
  dx: number,
  dy: number,
  options?: {
    readonly steps?: number
    readonly onMidDrag?: () => void
  },
): Promise<void> {
  const steps = options?.steps ?? 10
  const session = cdp()
  await session.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: Math.round(startX),
    y: Math.round(startY),
    button: "left",
    buttons: 1,
    clickCount: 1,
  })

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
    if (i === Math.floor(steps / 2)) {
      options?.onMidDrag?.()
    }
  }

  await session.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: Math.round(startX + dx),
    y: Math.round(startY + dy),
    button: "left",
    buttons: 0,
    clickCount: 1,
  })
  await nextFrames(4)
}

afterEach(async () => {
  vi.restoreAllMocks()
  window.scrollTo(0, 0)
  await page.viewport(1024, 768)
})

describe("ResponsiveInspector", () => {
  it("hydrates demo cleanly, switches payloads, cycles snap points via keyboard, and passes axe across panel/drawer/sheet", async () => {
    await page.viewport(1024, 768)

    const errorSpy = vi.spyOn(console, "error")
    const warnSpy = vi.spyOn(console, "warn")

    const tree = <ResponsiveInspectorDemo />
    const ssrHtml = renderToString(tree)

    const container = document.createElement("div")
    container.innerHTML = ssrHtml
    document.body.appendChild(container)

    const root = hydrateRoot(container, tree)
    try {
      await nextFrames(4)
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()

      // Open Edge Gateway in docked panel
      await page.getByRole("button", { name: "Inspect Edge Gateway" }).click()
      const panel = document.querySelector(
        '[data-slot="responsive-inspector-panel"]',
      ) as HTMLElement | null
      expect(panel).not.toBeNull()
      expect(panel?.tagName).toBe("ASIDE")
      await expect
        .element(page.getByRole("heading", { name: "Edge Gateway" }))
        .toBeVisible()

      // Switching to another detached trigger updates panel in place without closing
      await page.getByRole("button", { name: "Inspect Session Cache" }).click()
      await expect
        .element(page.getByRole("heading", { name: "Session Cache" }))
        .toBeVisible()
      expect(
        document.querySelector('[data-slot="responsive-inspector-panel"]'),
      ).not.toBeNull()

      const panelAxe = await runAxe(document.body)
      expect(panelAxe.violations).toEqual([])

      // Resize to mobile -> bottom Drawer at 0.3 peek
      await page.viewport(390, 844)
      const drawer = page.getByRole("dialog", { name: "Session Cache" })
      await expect.element(drawer).toBeVisible()
      await expect.element(drawer).toHaveAttribute("data-surface", "drawer")
      await expect.element(drawer).toHaveAttribute("data-edge", "bottom")

      // Keyboard cycleSnapPoint(): 0.3 -> 0.6 -> 1 -> 0.3
      const expandButton = page.getByRole("button", { name: /Details/i })
      await expect.element(expandButton).toBeVisible()
      ;(expandButton.element() as HTMLButtonElement).focus()
      await userEvent.keyboard("{Enter}")
      await expect.element(page.getByText(/Snap: 0\.6/)).toBeVisible()
      await userEvent.keyboard("{Enter}")
      await expect
        .element(page.getByRole("button", { name: /Collapse/i }))
        .toBeVisible()
      await userEvent.keyboard("{Enter}")
      await expect.element(page.getByText(/Snap: 0\.3/)).toBeVisible()

      const drawerAxe = await runAxe(document.body)
      expect(drawerAxe.violations).toEqual([])
    } finally {
      root.unmount()
      container.remove()
    }

    // Verify axe-core zero violations on both non-modal and modal Sheet
    const sheetView = await render(
      <div>
        <ResponsiveInspector
          defaultOpen
          responsive={{ base: { surface: "sheet", edge: "right" } }}
          modal={{ sheet: false }}
        >
          <ResponsiveInspectorContent>
            <ResponsiveInspectorHeader>
              <ResponsiveInspectorTitle>
                Non-modal Sheet Inspector
              </ResponsiveInspectorTitle>
              <ResponsiveInspectorDescription>
                Zero-backdrop companion sheet.
              </ResponsiveInspectorDescription>
            </ResponsiveInspectorHeader>
            <ResponsiveInspectorBody>
              <p>Non-modal body</p>
            </ResponsiveInspectorBody>
          </ResponsiveInspectorContent>
        </ResponsiveInspector>
      </div>,
    )
    try {
      const nonModalSheet = page.getByRole("dialog", {
        name: "Non-modal Sheet Inspector",
      })
      await expect.element(nonModalSheet).toBeVisible()
      expect(document.querySelector('[data-slot="sheet-overlay"]')).toBeNull()
      const nonModalSheetAxe = await runAxe(document.body)
      expect(nonModalSheetAxe.violations).toEqual([])
    } finally {
      await sheetView.unmount()
    }

    const modalSheetView = await render(
      <div>
        <ResponsiveInspector
          defaultOpen
          responsive={{ base: { surface: "sheet", edge: "right" } }}
          modal={{ sheet: true }}
        >
          <ResponsiveInspectorContent>
            <ResponsiveInspectorHeader>
              <ResponsiveInspectorTitle>
                Modal Sheet Inspector
              </ResponsiveInspectorTitle>
              <ResponsiveInspectorDescription>
                Blocking sheet with backdrop.
              </ResponsiveInspectorDescription>
            </ResponsiveInspectorHeader>
            <ResponsiveInspectorBody>
              <p>Modal body</p>
            </ResponsiveInspectorBody>
          </ResponsiveInspectorContent>
        </ResponsiveInspector>
      </div>,
    )
    try {
      const modalSheet = page.getByRole("dialog", {
        name: "Modal Sheet Inspector",
      })
      await expect.element(modalSheet).toBeVisible()
      expect(
        document.querySelector('[data-slot="sheet-overlay"]'),
      ).not.toBeNull()
      const modalSheetAxe = await runAxe(document.body)
      expect(modalSheetAxe.violations).toEqual([])
    } finally {
      await modalSheetView.unmount()
    }
  })

  it("keeps zero root wrapper DOM and canvas interactivity across panel, non-modal sheet, and non-modal drawer", async () => {
    function CanvasWorkspaceFixture() {
      const [clicks, setClicks] = useState(0)
      const [selected, setSelected] = useState("Node A")
      const [open, setOpen] = useState(false)

      return (
        <div
          data-testid="workspace-shell"
          className="flex min-h-[2000px] w-full items-start"
        >
          <ResponsiveInspector
            open={open}
            onOpenChange={setOpen}
            responsive={{
              base: { surface: "drawer", edge: "bottom" },
              sm: { surface: "sheet", edge: "right" },
              lg: "panel",
            }}
          >
            <main data-testid="workspace-main" className="min-w-0 flex-1 p-4">
              <div className="flex flex-col items-start gap-2">
                <ResponsiveInspectorTrigger
                  render={<Button variant="outline" />}
                >
                  Toggle inspector
                </ResponsiveInspectorTrigger>
                <Button
                  data-testid="canvas-action"
                  onClick={() => setClicks((c) => c + 1)}
                >
                  Canvas action ({clicks})
                </Button>
                <Button
                  data-testid="select-node-b"
                  onClick={() => {
                    setSelected("Node B")
                    setOpen(true)
                  }}
                >
                  Select Node B
                </Button>
                <Button
                  data-testid="programmatic-close"
                  onClick={() => setOpen(false)}
                >
                  Programmatic close
                </Button>
              </div>
              <div className="h-[1800px]" />
            </main>

            <ResponsiveInspectorContent>
              <ResponsiveInspectorHeader>
                <ResponsiveInspectorTitle>{selected}</ResponsiveInspectorTitle>
                <ResponsiveInspectorDescription>
                  Non-modal companion inspector.
                </ResponsiveInspectorDescription>
              </ResponsiveInspectorHeader>
              <ResponsiveInspectorBody>
                <Button data-testid="inside-inspector-btn" variant="outline">
                  Inside action
                </Button>
              </ResponsiveInspectorBody>
              <ResponsiveInspectorFooter>
                <ResponsiveInspectorClose render={<Button variant="outline" />}>
                  Close panel
                </ResponsiveInspectorClose>
              </ResponsiveInspectorFooter>
            </ResponsiveInspectorContent>
          </ResponsiveInspector>
        </div>
      )
    }

    // 1. Desktop "panel" (>= lg)
    await page.viewport(1200, 768)
    const view = await render(<CanvasWorkspaceFixture />)
    try {
      // Programmatically open while Select Node B has focus -> must NOT steal focus
      const selectB = page.getByTestId("select-node-b")
      await selectB.click()
      await expect
        .element(page.getByRole("heading", { name: "Node B" }))
        .toBeVisible()
      expect(document.activeElement).toBe(selectB.element())

      // Zero extra root wrapper DOM: <main> and <aside> share exact parent [data-testid="workspace-shell"]
      const shell = page.getByTestId("workspace-shell").element() as HTMLElement
      const mainEl = page.getByTestId("workspace-main").element() as HTMLElement
      const asideEl = document.querySelector(
        '[data-slot="responsive-inspector-panel"]',
      ) as HTMLElement
      expect(mainEl.parentElement).toBe(shell)
      expect(asideEl.parentElement).toBe(shell)
      expect(mainEl.getBoundingClientRect().width).toBeLessThan(
        shell.getBoundingClientRect().width - 200,
      )

      // Background canvas click fires and does NOT dismiss
      await page.getByTestId("canvas-action").click()
      await expect
        .element(page.getByTestId("canvas-action"))
        .toHaveTextContent("Canvas action (1)")
      expect(
        document.querySelector('[data-slot="responsive-inspector-panel"]'),
      ).not.toBeNull()

      // Page scroll stays unlocked
      window.scrollTo(0, 200)
      await nextFrames(2)
      expect(window.scrollY).toBeGreaterThanOrEqual(150)
      window.scrollTo(0, 0)

      // 2. Tablet non-modal "sheet" (sm..lg -> 700px)
      await page.viewport(700, 768)
      const sheetDialog = page.getByRole("dialog", { name: "Node B" })
      await expect.element(sheetDialog).toBeVisible()
      await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")
      // Zero blocking SheetOverlay backdrop (ResponsiveNonModalSheetContent)
      expect(document.querySelector('[data-slot="sheet-overlay"]')).toBeNull()
      // <main> automatically claims 100% width when Sheet portals out
      const sheetMainEl = page
        .getByTestId("workspace-main")
        .element() as HTMLElement
      expect(sheetMainEl.parentElement).toBe(shell)
      expect(
        Math.abs(
          sheetMainEl.getBoundingClientRect().width -
            shell.getBoundingClientRect().width,
        ),
      ).toBeLessThanOrEqual(2)

      // Canvas click fires, does not dismiss, focus stays on canvas
      await page.getByTestId("canvas-action").click()
      await expect
        .element(page.getByTestId("canvas-action"))
        .toHaveTextContent("Canvas action (2)")
      await expect.element(sheetDialog).toBeVisible()

      // Page scroll stays unlocked on non-modal Sheet
      window.scrollTo(0, 240)
      await nextFrames(2)
      expect(window.scrollY).toBeGreaterThanOrEqual(180)
      window.scrollTo(0, 0)

      // Programmatic close while focus is on canvas button keeps focus on canvas (does NOT jump to trigger)
      const closeExternal = page.getByTestId("programmatic-close")
      await closeExternal.click()
      await expect.element(sheetDialog).not.toBeInTheDocument()
      expect(document.activeElement).toBe(closeExternal.element())

      // Re-open via trigger, move focus INSIDE Sheet, close -> finalFocus restores to trigger
      const toggleTrigger = page.getByRole("button", {
        name: "Toggle inspector",
      })
      await toggleTrigger.click()
      await expect.element(sheetDialog).toBeVisible()
      ;(
        page.getByTestId("inside-inspector-btn").element() as HTMLButtonElement
      ).focus()
      await page.getByRole("button", { name: "Close panel" }).click()
      await expect.element(sheetDialog).not.toBeInTheDocument()
      await expect
        .poll(() => document.activeElement === toggleTrigger.element())
        .toBe(true)

      // 3. Mobile non-modal "drawer" (< sm -> 390px) at 0.3 peek
      await page.viewport(390, 844)
      await selectB.click()
      const drawerDialog = page.getByRole("dialog", { name: "Node B" })
      await expect.element(drawerDialog).toBeVisible()
      await expect
        .element(drawerDialog)
        .toHaveAttribute("data-surface", "drawer")
      // initialFocus={false} -> Select Node B retains focus
      expect(document.activeElement).toBe(selectB.element())
      // <main> claims 100% width when Drawer portals out
      const drawerMainEl = page
        .getByTestId("workspace-main")
        .element() as HTMLElement
      expect(drawerMainEl.parentElement).toBe(shell)
      expect(
        Math.abs(
          drawerMainEl.getBoundingClientRect().width -
            shell.getBoundingClientRect().width,
        ),
      ).toBeLessThanOrEqual(2)
      // Zero DrawerOverlay backdrop on modal={false}
      expect(document.querySelector('[data-slot="drawer-overlay"]')).toBeNull()

      // Canvas click fires and does NOT dismiss peeked Drawer
      await page.getByTestId("canvas-action").click()
      await expect
        .element(page.getByTestId("canvas-action"))
        .toHaveTextContent("Canvas action (3)")
      await expect.element(drawerDialog).toBeVisible()

      // Page scroll stays unlocked on non-modal Drawer
      window.scrollTo(0, 260)
      await nextFrames(2)
      expect(window.scrollY).toBeGreaterThanOrEqual(200)
      window.scrollTo(0, 0)
    } finally {
      await view.unmount()
    }
  })

  it("applies direct DrawerContent snap-point padding for scroll reachability at 148px/0.5 and negated padding-top on top edge", async () => {
    await page.viewport(390, 844)

    function TallScrollFixture({
      edge,
      snapPoint,
    }: {
      readonly edge: "bottom" | "top"
      readonly snapPoint: InspectorSnapPoint
    }) {
      return (
        <ResponsiveInspector
          defaultOpen
          snapPoints={["148px", 0.5, 1]}
          snapPoint={snapPoint}
          responsive={{ base: { surface: "drawer", edge } }}
        >
          <ResponsiveInspectorContent>
            <ResponsiveInspectorHeader>
              <ResponsiveInspectorTitle>
                Scroll Reachability ({edge})
              </ResponsiveInspectorTitle>
            </ResponsiveInspectorHeader>
            <ResponsiveInspectorBody data-testid="inspector-scroll-body">
              <div className="flex flex-col gap-3">
                {Array.from({ length: 18 }, (_, idx) => (
                  <div
                    key={idx}
                    className="rounded border border-border px-3 py-2 text-sm"
                  >
                    Property row {idx + 1}
                  </div>
                ))}
                <Button data-testid="bottommost-control" variant="outline">
                  Bottommost Save Control
                </Button>
              </div>
            </ResponsiveInspectorBody>
          </ResponsiveInspectorContent>
        </ResponsiveInspector>
      )
    }

    // Bottom edge at "148px" peek -> 0.5 mid -> 1 expanded
    const bottomView = await render(
      <TallScrollFixture edge="bottom" snapPoint="148px" />,
    )
    try {
      const popup = document.querySelector(
        '[data-slot="drawer-popup"]',
      ) as HTMLElement
      expect(popup).not.toBeNull()

      // Wait for ResizeObserver + 450ms Drawer entry transition to settle at "148px" peek
      await expect
        .poll(() => parseCssPx(getComputedStyle(popup).paddingBottom))
        .toBeGreaterThan(400)
      await expect
        .poll(() => Math.abs(popup.getBoundingClientRect().top - (844 - 148)))
        .toBeLessThanOrEqual(4)
      const peekPaddingBottom = parseCssPx(
        getComputedStyle(popup).paddingBottom,
      )

      // Scroll body to bottom and assert bottommost control is inside visible 148px peek area
      const bodyEl = page
        .getByTestId("inspector-scroll-body")
        .element() as HTMLElement
      bodyEl.scrollTop = bodyEl.scrollHeight
      await nextFrames(3)

      const bottomBtn = page
        .getByTestId("bottommost-control")
        .element() as HTMLElement
      const peekBtnRect = bottomBtn.getBoundingClientRect()
      expect(peekBtnRect.bottom).toBeLessThanOrEqual(window.innerHeight + 2)
      expect(peekBtnRect.top).toBeGreaterThanOrEqual(window.innerHeight - 160)

      // Switch to 0.5 mid snap point and wait for transition settle
      await bottomView.rerender(
        <TallScrollFixture edge="bottom" snapPoint={0.5} />,
      )
      await expect
        .poll(() => parseCssPx(getComputedStyle(popup).paddingBottom))
        .toBeLessThan(peekPaddingBottom - 100)
      await expect
        .poll(() => Math.abs(popup.getBoundingClientRect().top - 844 * 0.5))
        .toBeLessThanOrEqual(4)
      const midPaddingBottom = parseCssPx(getComputedStyle(popup).paddingBottom)
      expect(midPaddingBottom).toBeGreaterThan(100)

      bodyEl.scrollTop = bodyEl.scrollHeight
      await nextFrames(3)
      const midBtnRect = bottomBtn.getBoundingClientRect()
      expect(midBtnRect.bottom).toBeLessThanOrEqual(window.innerHeight + 2)

      // Switch to 1 expanded -> padding-bottom drops near 0
      await bottomView.rerender(
        <TallScrollFixture edge="bottom" snapPoint={1} />,
      )
      await expect
        .poll(() => parseCssPx(getComputedStyle(popup).paddingBottom))
        .toBeLessThanOrEqual(2)
    } finally {
      await bottomView.unmount()
    }

    // Top edge at "148px" peek -> negated padding-top directly on DrawerContent (Drawer.Popup)
    const topView = await render(
      <TallScrollFixture edge="top" snapPoint="148px" />,
    )
    try {
      const topPopup = document.querySelector(
        '[data-slot="drawer-popup"]',
      ) as HTMLElement
      expect(topPopup).not.toBeNull()
      await expect
        .poll(() => parseCssPx(getComputedStyle(topPopup).paddingTop))
        .toBeGreaterThan(400)
      await expect
        .poll(() => Math.abs(topPopup.getBoundingClientRect().bottom - 148))
        .toBeLessThanOrEqual(4)

      const bodyEl = page
        .getByTestId("inspector-scroll-body")
        .element() as HTMLElement
      bodyEl.scrollTop = bodyEl.scrollHeight
      await nextFrames(3)

      const bottomBtn = page
        .getByTestId("bottommost-control")
        .element() as HTMLElement
      const topBtnRect = bottomBtn.getBoundingClientRect()
      expect(topBtnRect.top).toBeGreaterThanOrEqual(-2)
      expect(topBtnRect.bottom).toBeLessThanOrEqual(160)
    } finally {
      await topView.unmount()
    }
  })

  it("enforces dismissBehavior peek-locked (zero exit flash, Escape steps to peek, Close/open=false close) vs dismissible", async () => {
    await page.viewport(390, 844)

    function DismissBehaviorFixture({
      behavior,
      controlledOpen,
      onControlledOpenChange,
    }: {
      readonly behavior: InspectorDismissBehavior
      readonly controlledOpen?: boolean
      readonly onControlledOpenChange?: (next: boolean) => void
    }) {
      function SnapReadout() {
        const { state, actions } = useResponsiveInspector()
        return (
          <div className="flex items-center gap-2">
            <span data-testid="snap-readout">
              {String(state.activeSnapPoint)}
            </span>
            <Button
              data-testid="expand-to-full"
              size="sm"
              onClick={() => actions.setSnapPoint(1)}
            >
              Full
            </Button>
          </div>
        )
      }

      return (
        <ResponsiveInspector
          defaultOpen={controlledOpen === undefined ? true : undefined}
          open={controlledOpen}
          onOpenChange={(next) => onControlledOpenChange?.(next)}
          dismissBehavior={behavior}
          snapPoints={["148px", 0.5, 1]}
          responsive={{ base: { surface: "drawer", edge: "bottom" } }}
        >
          <ResponsiveInspectorContent>
            <ResponsiveInspectorHeader>
              <ResponsiveInspectorTitle>
                Behavior ({behavior})
              </ResponsiveInspectorTitle>
            </ResponsiveInspectorHeader>
            <ResponsiveInspectorBody>
              <SnapReadout />
            </ResponsiveInspectorBody>
            <ResponsiveInspectorFooter>
              <ResponsiveInspectorClose render={<Button variant="outline" />}>
                Close drawer
              </ResponsiveInspectorClose>
            </ResponsiveInspectorFooter>
          </ResponsiveInspectorContent>
        </ResponsiveInspector>
      )
    }

    // 1. "peek-locked": swipe down below peek cancels nextSnapPoint===null with ZERO exit flash
    const peekView = await render(
      <DismissBehaviorFixture behavior="peek-locked" />,
    )
    try {
      const dialog = page.getByRole("dialog", {
        name: "Behavior (peek-locked)",
      })
      await expect.element(dialog).toBeVisible()
      const popup = document.querySelector(
        '[data-slot="drawer-popup"]',
      ) as HTMLElement
      await expect
        .poll(() => Math.abs(popup.getBoundingClientRect().top - (844 - 148)))
        .toBeLessThanOrEqual(4)

      let sawExitFlash = false
      const observer = new MutationObserver(() => {
        if (
          popup.hasAttribute("data-ending-style") ||
          popup.hasAttribute("data-swipe-dismiss")
        ) {
          sawExitFlash = true
        }
      })
      observer.observe(popup, {
        attributes: true,
        attributeFilter: ["data-ending-style", "data-swipe-dismiss"],
      })

      // Swipe down past midpoint of 148px peek (>74px) staying strictly inside 844px viewport
      let peekMidDragY = 0
      const rect = popup.getBoundingClientRect()
      await dispatchTouchDragFromPoint(
        rect.left + rect.width / 2,
        rect.top + 16,
        0,
        120,
        {
          steps: 10,
          settleFrames: 4,
          onMidDrag: () => {
            peekMidDragY = parseCssPx(
              getComputedStyle(popup).getPropertyValue(
                "--drawer-swipe-movement-y",
              ),
            )
          },
        },
      )
      await nextFrames(6)
      observer.disconnect()

      expect(peekMidDragY).toBeGreaterThan(15)
      expect(sawExitFlash).toBe(false)
      await expect.element(dialog).toBeVisible()
      await expect
        .element(page.getByTestId("snap-readout"))
        .toHaveTextContent("148px")

      // Expand to full (1), focus inside drawer, press Escape -> steps down to "148px" without closing
      await page.getByTestId("expand-to-full").click()
      await expect
        .element(page.getByTestId("snap-readout"))
        .toHaveTextContent("1")
      ;(page.getByTestId("expand-to-full").element() as HTMLElement).focus()
      await userEvent.keyboard("{Escape}")
      await expect
        .element(page.getByTestId("snap-readout"))
        .toHaveTextContent("148px")
      await expect.element(dialog).toBeVisible()

      // Pressing Escape again at peek stays open at "148px"
      await userEvent.keyboard("{Escape}")
      await nextFrames(4)
      await expect.element(dialog).toBeVisible()
      await expect
        .element(page.getByTestId("snap-readout"))
        .toHaveTextContent("148px")

      // Explicit Close button STILL closes cleanly in peek-locked
      await page.getByRole("button", { name: "Close drawer" }).click()
      await expect.element(dialog).not.toBeInTheDocument()
    } finally {
      await peekView.unmount()
    }

    // Controlled open={false} still closes cleanly in peek-locked
    const controlledPeek = await render(
      <DismissBehaviorFixture behavior="peek-locked" controlledOpen={true} />,
    )
    try {
      const dialog = page.getByRole("dialog", {
        name: "Behavior (peek-locked)",
      })
      await expect.element(dialog).toBeVisible()
      await controlledPeek.rerender(
        <DismissBehaviorFixture
          behavior="peek-locked"
          controlledOpen={false}
        />,
      )
      await expect.element(dialog).not.toBeInTheDocument()
    } finally {
      await controlledPeek.unmount()
    }

    // 2. "dismissible": swipe below peek and Escape both close cleanly
    const dismissibleView = await render(
      <DismissBehaviorFixture behavior="dismissible" />,
    )
    try {
      const dialog = page.getByRole("dialog", {
        name: "Behavior (dismissible)",
      })
      await expect.element(dialog).toBeVisible()
      const popup = document.querySelector(
        '[data-slot="drawer-popup"]',
      ) as HTMLElement
      await expect
        .poll(() => Math.abs(popup.getBoundingClientRect().top - (844 - 148)))
        .toBeLessThanOrEqual(4)

      let dismissMidDragY = 0
      const rect = popup.getBoundingClientRect()
      await dispatchTouchDragFromPoint(
        rect.left + rect.width / 2,
        rect.top + 16,
        0,
        120,
        {
          steps: 10,
          settleFrames: 4,
          onMidDrag: () => {
            dismissMidDragY = parseCssPx(
              getComputedStyle(popup).getPropertyValue(
                "--drawer-swipe-movement-y",
              ),
            )
          },
        },
      )
      expect(dismissMidDragY).toBeGreaterThan(15)
      await expect.element(dialog).not.toBeInTheDocument()
    } finally {
      await dismissibleView.unmount()
    }

    const dismissibleEscView = await render(
      <DismissBehaviorFixture behavior="dismissible" />,
    )
    try {
      const dialog = page.getByRole("dialog", {
        name: "Behavior (dismissible)",
      })
      await expect.element(dialog).toBeVisible()
      ;(page.getByTestId("expand-to-full").element() as HTMLElement).focus()
      await userEvent.keyboard("{Escape}")
      await expect.element(dialog).not.toBeInTheDocument()
    } finally {
      await dismissibleEscView.unmount()
    }
  })

  it("preserves open, payload, and snapPoint across drawer/sheet/panel swaps, resets on close, and morphs drawer edges in place", async () => {
    const handle = createResponsiveOverlayHandle<{ readonly label: string }>()

    function SwapReadout() {
      const { state, actions } = useResponsiveInspector()
      return (
        <div className="flex flex-col gap-2">
          <span data-testid="swap-state">
            {`${state.surface}:${String(state.activeSnapPoint)}:${String(state.isVerticalSnapActive)}`}
          </span>
          <Button
            data-testid="snap-half-btn"
            size="sm"
            onClick={() => actions.setSnapPoint(0.6)}
          >
            Snap 0.6
          </Button>
        </div>
      )
    }

    // 1. drawer -> sheet -> panel -> drawer swap + explicit close reset
    await page.viewport(390, 844)
    const swapView = await render(
      <div className="flex">
        <div className="flex gap-2 p-2">
          <ResponsiveInspectorTrigger
            handle={handle}
            id="row-a"
            payload={{ label: "Node Alpha" }}
            render={<Button variant="outline" />}
          >
            Open Alpha
          </ResponsiveInspectorTrigger>
          <ResponsiveInspectorTrigger
            handle={handle}
            id="row-b"
            payload={{ label: "Node Beta" }}
            render={<Button variant="outline" />}
          >
            Open Beta
          </ResponsiveInspectorTrigger>
        </div>

        <ResponsiveInspector
          handle={handle}
          responsive={{
            base: { surface: "drawer", edge: "bottom" },
            sm: { surface: "sheet", edge: "right" },
            lg: "panel",
          }}
        >
          {({ payload }) => (
            <ResponsiveInspectorContent>
              <ResponsiveInspectorHeader>
                <ResponsiveInspectorTitle>
                  {payload?.label ?? "Empty"}
                </ResponsiveInspectorTitle>
              </ResponsiveInspectorHeader>
              <ResponsiveInspectorBody>
                <SwapReadout />
              </ResponsiveInspectorBody>
              <ResponsiveInspectorFooter>
                <ResponsiveInspectorClose render={<Button variant="outline" />}>
                  Close swap
                </ResponsiveInspectorClose>
              </ResponsiveInspectorFooter>
            </ResponsiveInspectorContent>
          )}
        </ResponsiveInspector>
      </div>,
    )

    try {
      await page.getByRole("button", { name: "Open Alpha" }).click()
      await expect
        .element(page.getByRole("dialog", { name: "Node Alpha" }))
        .toBeVisible()
      await page.getByTestId("snap-half-btn").click()
      await expect
        .element(page.getByTestId("swap-state"))
        .toHaveTextContent("drawer:0.6:true")

      // Update detached handle payload to Node Beta
      handle.openWithPayload({ label: "Node Beta" })
      await expect
        .element(page.getByRole("dialog", { name: "Node Beta" }))
        .toBeVisible()

      // Swap drawer -> sheet (700px)
      await page.viewport(700, 844)
      await expect
        .element(page.getByRole("dialog", { name: "Node Beta" }))
        .toHaveAttribute("data-surface", "sheet")
      await expect
        .element(page.getByTestId("swap-state"))
        .toHaveTextContent("sheet:0.6:false")

      // Swap sheet -> panel (1100px)
      await page.viewport(1100, 844)
      await expect
        .element(page.getByRole("heading", { name: "Node Beta" }))
        .toBeVisible()
      await expect
        .element(page.getByTestId("swap-state"))
        .toHaveTextContent("panel:0.6:false")

      // Swap panel -> drawer (390px) -> open, payload, and activeSnapPoint 0.6 all survived!
      await page.viewport(390, 844)
      await expect
        .element(page.getByRole("dialog", { name: "Node Beta" }))
        .toHaveAttribute("data-surface", "drawer")
      await expect
        .element(page.getByTestId("swap-state"))
        .toHaveTextContent("drawer:0.6:true")

      // Explicit close resets uncontrolled activeSnapPoint back to 0.3
      await page.getByRole("button", { name: "Close swap" }).click()
      await expect
        .element(page.getByRole("dialog", { name: "Node Beta" }))
        .not.toBeInTheDocument()

      await page.getByRole("button", { name: "Open Alpha" }).click()
      await expect
        .element(page.getByTestId("swap-state"))
        .toHaveTextContent("drawer:0.3:true")
    } finally {
      await swapView.unmount()
    }

    // 2. Zero-unmount drawer (bottom) <-> drawer (right) morph
    const errorSpy = vi.spyOn(console, "error")
    const warnSpy = vi.spyOn(console, "warn")

    await page.viewport(390, 844)
    const morphView = await render(
      <ResponsiveInspector
        defaultOpen
        responsive={{
          base: { surface: "drawer", edge: "bottom" },
          md: { surface: "drawer", edge: "right" },
        }}
      >
        <ResponsiveInspectorContent>
          <ResponsiveInspectorHeader>
            <ResponsiveInspectorTitle>Morph Inspector</ResponsiveInspectorTitle>
          </ResponsiveInspectorHeader>
          <ResponsiveInspectorBody>
            <SwapReadout />
            <input
              data-testid="morph-draft-input"
              aria-label="Draft note"
              defaultValue=""
            />
          </ResponsiveInspectorBody>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )

    try {
      const dialog = page.getByRole("dialog", { name: "Morph Inspector" })
      await expect.element(dialog).toHaveAttribute("data-edge", "bottom")
      await page.getByTestId("snap-half-btn").click()
      await expect
        .element(page.getByTestId("swap-state"))
        .toHaveTextContent("drawer:0.6:true")

      const inputBefore = document.querySelector(
        '[data-testid="morph-draft-input"]',
      ) as HTMLInputElement
      await page.getByTestId("morph-draft-input").fill("Keep across morph")

      // Morph bottom -> right in place (zero unmount, zero useControlled warnings)
      await page.viewport(1024, 768)
      await expect.element(dialog).toHaveAttribute("data-edge", "right")
      await expect
        .element(page.getByTestId("swap-state"))
        .toHaveTextContent("drawer:0.6:false")
      await nextFrames(4)

      const inputOnRight = document.querySelector(
        '[data-testid="morph-draft-input"]',
      ) as HTMLInputElement
      expect(inputOnRight).toBe(inputBefore)
      expect(inputOnRight.value).toBe("Keep across morph")

      // Morph right -> bottom in place (restores vertical snap at 0.6)
      await page.viewport(390, 844)
      await expect.element(dialog).toHaveAttribute("data-edge", "bottom")
      await expect
        .element(page.getByTestId("swap-state"))
        .toHaveTextContent("drawer:0.6:true")
      await nextFrames(4)

      const inputBackBottom = document.querySelector(
        '[data-testid="morph-draft-input"]',
      ) as HTMLInputElement
      expect(inputBackBottom).toBe(inputBefore)
      expect(inputBackBottom.value).toBe("Keep across morph")

      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      await morphView.unmount()
    }
  })

  it("isolates inner Slider drag via selective data-base-ui-swipe-ignore='' (keeping --drawer-swipe-movement-y === 0) while keeping header snap dragging active", async () => {
    await page.viewport(390, 844)

    function SliderIsolationFixture() {
      const [val, setVal] = useState(50)
      return (
        <ResponsiveInspector
          defaultOpen
          defaultSnapPoint={0.5}
          snapPoints={["148px", 0.5, 1]}
          responsive={{ base: { surface: "drawer", edge: "bottom" } }}
        >
          <ResponsiveInspectorContent>
            <ResponsiveInspectorHeader data-testid="draggable-header">
              <ResponsiveInspectorTitle>
                Slider Isolation
              </ResponsiveInspectorTitle>
            </ResponsiveInspectorHeader>
            <ResponsiveInspectorBody>
              <div className="flex flex-col gap-4">
                <span data-testid="slider-val">{val}</span>
                <Slider
                  data-testid="inner-slider"
                  data-base-ui-swipe-ignore=""
                  aria-label="Opacity"
                  value={[val]}
                  min={0}
                  max={100}
                  onValueChange={(next) => {
                    const numeric = Array.isArray(next) ? next[0] : next
                    if (typeof numeric === "number") {
                      setVal(numeric)
                    }
                  }}
                />
                <div
                  role="tablist"
                  data-base-ui-swipe-ignore=""
                  className="relative flex gap-2 overflow-x-auto"
                >
                  <button type="button" role="tab" aria-selected="true">
                    Style
                  </button>
                  <button type="button" role="tab" aria-selected="false">
                    Layout
                  </button>
                </div>
              </div>
            </ResponsiveInspectorBody>
          </ResponsiveInspectorContent>
        </ResponsiveInspector>
      )
    }

    const view = await render(<SliderIsolationFixture />)
    try {
      const popup = document.querySelector(
        '[data-slot="drawer-popup"]',
      ) as HTMLElement
      await expect
        .poll(() => parseCssPx(getComputedStyle(popup).paddingBottom))
        .toBeGreaterThan(100)

      const sliderEl = page.getByTestId("inner-slider").element() as HTMLElement
      const sliderRect = sliderEl.getBoundingClientRect()

      let maxObservedSwipeY = 0
      const sampleSwipeY = () => {
        const movement = parseCssPx(
          getComputedStyle(popup).getPropertyValue("--drawer-swipe-movement-y"),
        )
        maxObservedSwipeY = Math.max(maxObservedSwipeY, Math.abs(movement))
      }

      // Drag slider horizontally + vertically downward -> drawer must NOT move
      await dispatchPointerDragFromPoint(
        sliderRect.left + sliderRect.width * 0.5,
        sliderRect.top + sliderRect.height / 2,
        80,
        40,
        { onMidDrag: sampleSwipeY },
      )
      sampleSwipeY()

      expect(maxObservedSwipeY).toBe(0)
      expect(
        Number(page.getByTestId("slider-val").element().textContent),
      ).toBeGreaterThan(50)
      expect(popup.hasAttribute("data-swiping")).toBe(false)

      // Dragging the header (without swipe-ignore) still moves the Drawer snap gesture
      const headerEl = page
        .getByTestId("draggable-header")
        .element() as HTMLElement
      const headerRect = headerEl.getBoundingClientRect()
      let maxHeaderSwipeY = 0
      const sampleHeaderSwipeY = () => {
        const movement = parseCssPx(
          getComputedStyle(popup).getPropertyValue("--drawer-swipe-movement-y"),
        )
        maxHeaderSwipeY = Math.max(maxHeaderSwipeY, Math.abs(movement))
      }
      await dispatchTouchDragFromPoint(
        headerRect.left + headerRect.width / 2,
        headerRect.top + headerRect.height / 2,
        0,
        90,
        { steps: 10, settleFrames: 4, onMidDrag: sampleHeaderSwipeY },
      )
      expect(maxHeaderSwipeY).toBeGreaterThan(0)
    } finally {
      await view.unmount()
    }
  })

  it("handles showCloseButton, zero dangling panel ARIA IDs, panelProps, SheetHeader/Footer delegation, and snapPoints warning", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    function AriaAndCloseFixture({
      showTitle,
      showDescription,
      showFooter,
      showCloseButton,
      open,
      surface,
      snapPoints,
    }: {
      readonly showTitle: boolean
      readonly showDescription: boolean
      readonly showFooter: boolean
      readonly showCloseButton?: boolean
      readonly open: boolean
      readonly surface: "panel" | "drawer" | "sheet"
      readonly snapPoints?: readonly InspectorSnapPoint[]
    }) {
      return (
        <ResponsiveInspector
          open={open}
          snapPoints={snapPoints}
          responsive={{ base: surface }}
          panelProps={{ side: "left", keepMounted: true }}
        >
          <ResponsiveInspectorContent showCloseButton={showCloseButton}>
            <ResponsiveInspectorHeader>
              {showTitle ? (
                <ResponsiveInspectorTitle>Panel Title</ResponsiveInspectorTitle>
              ) : null}
              {showDescription ? (
                <ResponsiveInspectorDescription>
                  Panel Description
                </ResponsiveInspectorDescription>
              ) : null}
            </ResponsiveInspectorHeader>
            <ResponsiveInspectorBody>
              <span>Inspector body</span>
            </ResponsiveInspectorBody>
            {showFooter ? (
              <ResponsiveInspectorFooter>Footer</ResponsiveInspectorFooter>
            ) : null}
          </ResponsiveInspectorContent>
        </ResponsiveInspector>
      )
    }

    const view = await render(
      <AriaAndCloseFixture
        open={false}
        surface="panel"
        showTitle={false}
        showDescription={false}
        showFooter={false}
        snapPoints={["50dvh", "50%", "148px"]}
      />,
    )

    try {
      // Dev warning fired once for unsupported dvh / % units
      await expect
        .poll(() => warnSpy.mock.calls.length)
        .toBeGreaterThanOrEqual(1)
      expect(
        warnSpy.mock.calls.some((call) =>
          String(call[0]).includes("Unsupported snapPoints unit"),
        ),
      ).toBe(true)

      // keepMounted keeps hidden <aside data-side="left"> in DOM when closed
      const aside = document.querySelector(
        '[data-slot="responsive-inspector-panel"]',
      ) as HTMLElement
      expect(aside).not.toBeNull()
      expect(aside.hidden).toBe(true)
      expect(aside.getAttribute("data-side")).toBe("left")

      // Open without Title or Description -> ZERO dangling aria-labelledby / aria-describedby
      await view.rerender(
        <AriaAndCloseFixture
          open={true}
          surface="panel"
          showTitle={false}
          showDescription={false}
          showFooter={false}
        />,
      )
      expect(aside.hidden).toBe(false)
      expect(aside.hasAttribute("aria-labelledby")).toBe(false)
      expect(aside.hasAttribute("aria-describedby")).toBe(false)
      const panelHeader = aside.querySelector(
        '[data-slot="sheet-header"][data-surface="panel"]',
      ) as HTMLElement | null
      expect(panelHeader).not.toBeNull()
      expect(getComputedStyle(panelHeader!).flexShrink).toBe("0")
      const headerInnerWithClose = panelHeader!
        .firstElementChild as HTMLElement | null
      const clearanceWithClose =
        headerInnerWithClose !== null
          ? parseCssPx(getComputedStyle(headerInnerWithClose).paddingInlineEnd)
          : 0
      expect(clearanceWithClose).toBeGreaterThan(0)
      // Default showCloseButton on panel is true
      await expect
        .element(page.getByRole("button", { name: "Close" }))
        .toBeVisible()

      // Mount Title, Description, Footer -> IDs attach and point to real DOM nodes
      await view.rerender(
        <AriaAndCloseFixture
          open={true}
          surface="panel"
          showTitle={true}
          showDescription={true}
          showFooter={true}
          showCloseButton={false}
        />,
      )
      const labelledBy = aside.getAttribute("aria-labelledby")
      const describedBy = aside.getAttribute("aria-describedby")
      expect(labelledBy).toBeTruthy()
      expect(describedBy).toBeTruthy()
      expect(document.getElementById(labelledBy!)?.textContent).toBe(
        "Panel Title",
      )
      expect(document.getElementById(describedBy!)?.textContent).toBe(
        "Panel Description",
      )
      const updatedPanelHeader = aside.querySelector(
        '[data-slot="sheet-header"][data-surface="panel"]',
      ) as HTMLElement | null
      expect(updatedPanelHeader).not.toBeNull()
      const headerInnerWithoutClose = updatedPanelHeader!
        .firstElementChild as HTMLElement | null
      const clearanceWithoutClose =
        headerInnerWithoutClose !== null
          ? parseCssPx(
              getComputedStyle(headerInnerWithoutClose).paddingInlineEnd,
            )
          : 0
      expect(clearanceWithoutClose).toBeLessThan(clearanceWithClose)
      const panelFooter = aside.querySelector(
        '[data-slot="sheet-footer"][data-surface="panel"]',
      ) as HTMLElement | null
      expect(panelFooter).not.toBeNull()
      expect(getComputedStyle(panelFooter!).flexShrink).toBe("0")
      // Explicit showCloseButton={false} hides close button on panel
      expect(
        aside.querySelector('[data-slot="responsive-inspector-close"]'),
      ).toBeNull()

      // Drawer default showCloseButton is false; explicit true shows it
      await view.rerender(
        <AriaAndCloseFixture
          open={true}
          surface="drawer"
          showTitle={true}
          showDescription={false}
          showFooter={false}
        />,
      )
      expect(document.querySelector('[data-slot="drawer-close"]')).toBeNull()

      await view.rerender(
        <AriaAndCloseFixture
          open={true}
          surface="drawer"
          showTitle={true}
          showDescription={false}
          showFooter={false}
          showCloseButton={true}
        />,
      )
      expect(
        document.querySelector('[data-slot="drawer-close"]'),
      ).not.toBeNull()
    } finally {
      await view.unmount()
    }
  })

  it('populates actionsRef and fires onOpenChangeComplete on "panel" open/close transitions without firing on mount or surface swap', async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    await page.viewport(1280, 800)

    const completeCalls: boolean[] = []
    const actionsRef = createRef<ResponsiveOverlayPrimitiveActions | null>()
    let vetoClose = false

    function PanelActionsFixture() {
      return (
        <main className="flex min-h-80">
          <ResponsiveInspector
            responsive={{ base: "drawer", md: "panel" }}
            actionsRef={actionsRef}
            onOpenChange={(nextOpen, details) => {
              if (!nextOpen && vetoClose) {
                details.cancel()
              }
            }}
            onOpenChangeComplete={(nextOpen) => {
              completeCalls.push(nextOpen)
            }}
          >
            <div className="flex-1 p-4">
              <ResponsiveInspectorTrigger render={<Button variant="outline" />}>
                Open Panel
              </ResponsiveInspectorTrigger>
            </div>
            <ResponsiveInspectorContent>
              <ResponsiveInspectorHeader>
                <ResponsiveInspectorTitle>
                  Panel Inspector
                </ResponsiveInspectorTitle>
              </ResponsiveInspectorHeader>
              <ResponsiveInspectorBody>
                <p>Panel details</p>
              </ResponsiveInspectorBody>
            </ResponsiveInspectorContent>
          </ResponsiveInspector>
        </main>
      )
    }

    const view = await render(<PanelActionsFixture />)
    try {
      await nextFrames(3)
      // Does NOT fire on initial mount
      expect(completeCalls).toEqual([])
      expect(actionsRef.current).not.toBeNull()

      // Open panel -> fires onOpenChangeComplete(true)
      await page.getByRole("button", { name: "Open Panel" }).click()
      await expect
        .element(page.getByRole("complementary", { name: "Panel Inspector" }))
        .toBeVisible()
      await expect.poll(() => completeCalls).toEqual([true])

      // Live resize panel -> drawer -> panel while open does NOT spuriously fire onOpenChangeComplete on swap
      await page.viewport(390, 844)
      await expect
        .element(page.getByRole("dialog", { name: "Panel Inspector" }))
        .toHaveAttribute("data-surface", "drawer")
      await page.viewport(1280, 800)
      await expect
        .element(page.getByRole("complementary", { name: "Panel Inspector" }))
        .toBeVisible()
      await nextFrames(3)
      expect(completeCalls).toEqual([true])

      vetoClose = true
      actionsRef.current?.close()
      await nextFrames(3)
      await expect
        .element(page.getByRole("complementary", { name: "Panel Inspector" }))
        .toBeVisible()
      expect(completeCalls).toEqual([true])

      vetoClose = false
      actionsRef.current?.close()
      await expect
        .element(page.getByRole("complementary", { name: "Panel Inspector" }))
        .not.toBeInTheDocument()
      await expect.poll(() => completeCalls).toEqual([true, false])
    } finally {
      await view.unmount()
    }

    expect(actionsRef.current).toBeNull()
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it('dismisses Sheet and horizontal Drawer normally on Escape under dismissBehavior="peek-locked" and aligns default disablePointerDismissal with modal === false', async () => {
    await page.viewport(1024, 768)

    // 1. peek-locked on Sheet -> Escape dismisses normally
    const peekSheetView = await render(
      <ResponsiveInspector
        defaultOpen
        dismissBehavior="peek-locked"
        responsive={{ base: { surface: "sheet", edge: "right" } }}
      >
        <ResponsiveInspectorContent>
          <ResponsiveInspectorHeader>
            <ResponsiveInspectorTitle>
              Peek-Locked Sheet
            </ResponsiveInspectorTitle>
          </ResponsiveInspectorHeader>
          <ResponsiveInspectorBody>
            <Button data-testid="peek-sheet-btn">Sheet focus target</Button>
          </ResponsiveInspectorBody>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )
    try {
      const dialog = page.getByRole("dialog", { name: "Peek-Locked Sheet" })
      await expect.element(dialog).toBeVisible()
      ;(page.getByTestId("peek-sheet-btn").element() as HTMLElement).focus()
      await userEvent.keyboard("{Escape}")
      await expect.element(dialog).not.toBeInTheDocument()
    } finally {
      await peekSheetView.unmount()
    }

    // 2. peek-locked on horizontal Drawer (edge: "right") -> Escape dismisses normally
    const peekHorizontalDrawerView = await render(
      <ResponsiveInspector
        defaultOpen
        dismissBehavior="peek-locked"
        responsive={{ base: { surface: "drawer", edge: "right" } }}
      >
        <ResponsiveInspectorContent>
          <ResponsiveInspectorHeader>
            <ResponsiveInspectorTitle>
              Peek-Locked Horizontal Drawer
            </ResponsiveInspectorTitle>
          </ResponsiveInspectorHeader>
          <ResponsiveInspectorBody>
            <Button data-testid="peek-hdrawer-btn">Drawer focus target</Button>
          </ResponsiveInspectorBody>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )
    try {
      const dialog = page.getByRole("dialog", {
        name: "Peek-Locked Horizontal Drawer",
      })
      await expect.element(dialog).toBeVisible()
      ;(page.getByTestId("peek-hdrawer-btn").element() as HTMLElement).focus()
      await userEvent.keyboard("{Escape}")
      await expect.element(dialog).not.toBeInTheDocument()
    } finally {
      await peekHorizontalDrawerView.unmount()
    }

    // 3. modal Sheet (default disablePointerDismissal) -> backdrop click dismisses by default
    const modalSheetView = await render(
      <ResponsiveInspector
        defaultOpen
        modal={{ sheet: true }}
        responsive={{ base: { surface: "sheet", edge: "right" } }}
      >
        <ResponsiveInspectorContent>
          <ResponsiveInspectorHeader>
            <ResponsiveInspectorTitle>
              Modal Sheet Backdrop
            </ResponsiveInspectorTitle>
          </ResponsiveInspectorHeader>
          <ResponsiveInspectorBody>
            <p>Modal sheet content</p>
          </ResponsiveInspectorBody>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )
    try {
      const dialog = page.getByRole("dialog", { name: "Modal Sheet Backdrop" })
      await expect.element(dialog).toBeVisible()
      await page.getByRole("dialog", { name: "Modal Sheet Backdrop" })
      // Click on backdrop (left side of 1024px viewport, outside right-anchored sheet)
      await userEvent.click(document.body, { position: { x: 40, y: 40 } })
      await expect.element(dialog).not.toBeInTheDocument()
    } finally {
      await modalSheetView.unmount()
    }

    // 4. modal Drawer (default disablePointerDismissal) -> backdrop click dismisses by default
    await page.viewport(390, 844)
    const modalDrawerView = await render(
      <ResponsiveInspector
        defaultOpen
        modal={{ drawer: true }}
        responsive={{ base: { surface: "drawer", edge: "bottom" } }}
      >
        <ResponsiveInspectorContent>
          <ResponsiveInspectorHeader>
            <ResponsiveInspectorTitle>
              Modal Drawer Backdrop
            </ResponsiveInspectorTitle>
          </ResponsiveInspectorHeader>
          <ResponsiveInspectorBody>
            <p>Modal drawer content</p>
          </ResponsiveInspectorBody>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )
    try {
      const dialog = page.getByRole("dialog", { name: "Modal Drawer Backdrop" })
      await expect.element(dialog).toBeVisible()
      const overlay = document.querySelector(
        '[data-slot="drawer-overlay"]',
      ) as HTMLElement | null
      expect(overlay).not.toBeNull()
      // Click near top of viewport above peeked bottom drawer
      await userEvent.click(document.body, { position: { x: 195, y: 40 } })
      await expect.element(dialog).not.toBeInTheDocument()
    } finally {
      await modalDrawerView.unmount()
    }

    // 5. Explicit overrides win: modal Sheet with sheetProps.disablePointerDismissal={true} stays open on backdrop click
    await page.viewport(1024, 768)
    const lockedModalSheetView = await render(
      <ResponsiveInspector
        defaultOpen
        modal={{ sheet: true }}
        sheetProps={{ disablePointerDismissal: true }}
        responsive={{ base: { surface: "sheet", edge: "right" } }}
      >
        <ResponsiveInspectorContent>
          <ResponsiveInspectorHeader>
            <ResponsiveInspectorTitle>
              Locked Modal Sheet
            </ResponsiveInspectorTitle>
          </ResponsiveInspectorHeader>
          <ResponsiveInspectorBody>
            <p>Locked modal sheet content</p>
          </ResponsiveInspectorBody>
        </ResponsiveInspectorContent>
      </ResponsiveInspector>,
    )
    try {
      const dialog = page.getByRole("dialog", { name: "Locked Modal Sheet" })
      await expect.element(dialog).toBeVisible()
      await userEvent.click(document.body, { position: { x: 40, y: 40 } })
      await nextFrames(4)
      await expect.element(dialog).toBeVisible()
    } finally {
      await lockedModalSheetView.unmount()
    }

    // 6. Explicit override on non-modal Sheet: disablePointerDismissal={false} dismisses on outside click
    const outsideDismissNonModalSheetView = await render(
      <div>
        <button type="button" data-testid="outside-canvas-btn">
          Outside canvas
        </button>
        <ResponsiveInspector
          defaultOpen
          modal={{ sheet: false }}
          disablePointerDismissal={false}
          responsive={{ base: { surface: "sheet", edge: "right" } }}
        >
          <ResponsiveInspectorContent>
            <ResponsiveInspectorHeader>
              <ResponsiveInspectorTitle>
                Dismissible Non-Modal Sheet
              </ResponsiveInspectorTitle>
            </ResponsiveInspectorHeader>
            <ResponsiveInspectorBody>
              <p>Dismissible non-modal sheet content</p>
            </ResponsiveInspectorBody>
          </ResponsiveInspectorContent>
        </ResponsiveInspector>
      </div>,
    )
    try {
      const dialog = page.getByRole("dialog", {
        name: "Dismissible Non-Modal Sheet",
      })
      await expect.element(dialog).toBeVisible()
      await page.getByTestId("outside-canvas-btn").click()
      await expect.element(dialog).not.toBeInTheDocument()
    } finally {
      await outsideDismissNonModalSheetView.unmount()
    }
  })

  it("delegates panel Trigger and Close to Base UI ButtonPrimitive with nativeButton={false}, Enter/Space, disabled, data-popup-open, and single overlay actions chain", async () => {
    await page.viewport(1024, 768)

    function OverlayCloseButton() {
      const { actions } = useResponsiveOverlay()
      return (
        <Button
          data-testid="overlay-ctx-close"
          variant="outline"
          onClick={() => actions.close()}
        >
          Close via overlay actions
        </Button>
      )
    }

    let vetoNextTriggerClick = false

    const view = await render(
      <div className="flex min-h-80">
        <ResponsiveInspector responsive={{ base: "panel" }}>
          <div className="flex flex-1 flex-col items-start gap-2 p-4">
            <ResponsiveInspectorTrigger
              data-testid="panel-non-native-trigger"
              nativeButton={false}
              onClick={(event) => {
                if (vetoNextTriggerClick) {
                  event.preventBaseUIHandler()
                }
              }}
              style={(state) => ({
                opacity: state.open ? 1 : 0.9,
              })}
              render={(props, state) => (
                <div
                  {...props}
                  data-render-open={String(state.open)}
                  data-render-disabled={String(state.disabled)}
                />
              )}
            >
              Non-native Panel Trigger
            </ResponsiveInspectorTrigger>
            <ResponsiveInspectorTrigger
              data-testid="panel-disabled-trigger"
              nativeButton={false}
              disabled
              render={<span />}
            >
              Disabled Panel Trigger
            </ResponsiveInspectorTrigger>
          </div>
          <ResponsiveInspectorContent>
            <ResponsiveInspectorHeader>
              <ResponsiveInspectorTitle>
                ButtonPrimitive Panel
              </ResponsiveInspectorTitle>
            </ResponsiveInspectorHeader>
            <ResponsiveInspectorBody>
              <OverlayCloseButton />
            </ResponsiveInspectorBody>
            <ResponsiveInspectorFooter>
              <ResponsiveInspectorClose
                data-testid="panel-non-native-close"
                nativeButton={false}
                render={<span />}
              >
                Close via span
              </ResponsiveInspectorClose>
              <ResponsiveInspectorClose
                data-testid="panel-disabled-close"
                nativeButton={false}
                disabled
                render={<span />}
              >
                Disabled close
              </ResponsiveInspectorClose>
            </ResponsiveInspectorFooter>
          </ResponsiveInspectorContent>
        </ResponsiveInspector>
      </div>,
    )

    try {
      const trigger = page.getByTestId("panel-non-native-trigger")
      const disabledTrigger = page.getByTestId("panel-disabled-trigger")
      const triggerEl = trigger.element() as HTMLElement

      // Closed state: no data-popup-open, no data-open, no data-closed; render/className state receives { open: false }
      expect(triggerEl.getAttribute("role")).toBe("button")
      expect(triggerEl.getAttribute("tabindex")).toBe("0")
      expect(triggerEl.hasAttribute("data-popup-open")).toBe(false)
      expect(triggerEl.hasAttribute("data-open")).toBe(false)
      expect(triggerEl.hasAttribute("data-closed")).toBe(false)
      expect(triggerEl.getAttribute("data-render-open")).toBe("false")
      expect(triggerEl.getAttribute("data-render-disabled")).toBe("false")
      expect(triggerEl.style.opacity).toBe("0.9")

      // Disabled non-native trigger ignores clicks and keyboard activation
      const disabledTriggerEl = disabledTrigger.element() as HTMLElement
      expect(disabledTriggerEl.getAttribute("aria-disabled")).toBe("true")
      expect(disabledTriggerEl.getAttribute("tabindex")).toBe("-1")
      expect(disabledTriggerEl.hasAttribute("data-disabled")).toBe(true)
      disabledTriggerEl.click()
      await nextFrames(2)
      expect(
        document.querySelector('[data-slot="responsive-inspector-panel"]'),
      ).toBeNull()

      // preventBaseUIHandler() vetoes panel trigger click
      vetoNextTriggerClick = true
      await trigger.click()
      await nextFrames(2)
      expect(
        document.querySelector('[data-slot="responsive-inspector-panel"]'),
      ).toBeNull()
      vetoNextTriggerClick = false

      // Activate non-native trigger via Enter key
      triggerEl.focus()
      await userEvent.keyboard("{Enter}")
      const panel = page.getByRole("complementary", {
        name: "ButtonPrimitive Panel",
      })
      await expect.element(panel).toBeVisible()
      expect(triggerEl.hasAttribute("data-popup-open")).toBe(true)
      expect(triggerEl.hasAttribute("data-open")).toBe(false)
      expect(triggerEl.getAttribute("data-render-open")).toBe("true")
      expect(triggerEl.getAttribute("data-render-disabled")).toBe("false")
      expect(triggerEl.style.opacity).toBe("1")

      // Disabled non-native close does NOT close the panel
      const disabledCloseEl = page
        .getByTestId("panel-disabled-close")
        .element() as HTMLElement
      expect(disabledCloseEl.getAttribute("aria-disabled")).toBe("true")
      expect(disabledCloseEl.getAttribute("tabindex")).toBe("-1")
      expect(disabledCloseEl.hasAttribute("data-disabled")).toBe(true)
      disabledCloseEl.click()
      await nextFrames(2)
      await expect.element(panel).toBeVisible()

      const axeResults = await runAxe(document.body)
      expect(axeResults.violations).toEqual([])

      // Activate non-native close via Space key -> closes panel & restores focus to trigger
      const nonNativeCloseEl = page
        .getByTestId("panel-non-native-close")
        .element() as HTMLElement
      expect(nonNativeCloseEl.getAttribute("role")).toBe("button")
      expect(nonNativeCloseEl.getAttribute("tabindex")).toBe("0")
      nonNativeCloseEl.focus()
      await userEvent.keyboard(" ")
      await expect.element(panel).not.toBeInTheDocument()
      expect(triggerEl.hasAttribute("data-popup-open")).toBe(false)
      await expect.poll(() => document.activeElement === triggerEl).toBe(true)

      // Activate non-native trigger via Space key -> opens panel
      await userEvent.keyboard(" ")
      await expect.element(panel).toBeVisible()

      // Single controller.actionsRef chain: useResponsiveOverlay().actions.close() closes panel even without consumer actionsRef prop
      await page.getByTestId("overlay-ctx-close").click()
      await expect.element(panel).not.toBeInTheDocument()
      await expect.poll(() => document.activeElement === triggerEl).toBe(true)
    } finally {
      await view.unmount()
    }
  })

  it("fits default peek chrome budget with 2-line description and safe-area, cycles monotonically on landscape 844x390, and scopes 20px >=3:1 swipe handle strictly to vertical edges", async () => {
    const slot = (name: string) =>
      document.querySelector<HTMLElement>(`[data-slot="${name}"]`)!
    const assertHandleContrast = (popup: HTMLElement, handle: HTMLElement) => {
      const c = document.createElement("canvas")
      c.width = 1
      c.height = 1
      const ctx = c.getContext("2d")!
      const lum = (d: Uint8ClampedArray) => {
        const ch = (v: number) =>
          v / 255 <= 0.04045
            ? v / 255 / 12.92
            : ((v / 255 + 0.055) / 1.055) ** 2.4
        return (
          0.2126 * ch(d[0] ?? 0) +
          0.7152 * ch(d[1] ?? 0) +
          0.0722 * ch(d[2] ?? 0)
        )
      }
      ctx.fillStyle = getComputedStyle(popup).backgroundColor
      ctx.fillRect(0, 0, 1, 1)
      const l1 = lum(ctx.getImageData(0, 0, 1, 1).data)
      ctx.fillStyle = getComputedStyle(handle, "::after").backgroundColor
      ctx.fillRect(0, 0, 1, 1)
      const l2 = lum(ctx.getImageData(0, 0, 1, 1).data)
      expect(
        (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05),
      ).toBeGreaterThanOrEqual(3)
    }

    function CycleButton() {
      const { state, actions } = useResponsiveInspector()
      return (
        <Button
          data-testid="geom-cycle-btn"
          size="sm"
          onClick={actions.cycleSnapPoint}
        >
          Snap {String(state.activeSnapPoint)}
        </Button>
      )
    }

    function PeekFixture({
      edge,
      showFooter = true,
      showCloseButton,
    }: {
      readonly edge: "bottom" | "top" | "left" | "right"
      readonly showFooter?: boolean
      readonly showCloseButton?: boolean
    }) {
      return (
        <ResponsiveInspector
          defaultOpen
          responsive={{ base: { surface: "drawer", edge } }}
        >
          <CycleButton />
          <ResponsiveInspectorContent showCloseButton={showCloseButton}>
            <ResponsiveInspectorHeader>
              <ResponsiveInspectorTitle>
                Node Properties
              </ResponsiveInspectorTitle>
              <ResponsiveInspectorDescription>
                Inspect active cluster routing policies and real-time latency
                budgets across regions without losing canvas focus.
              </ResponsiveInspectorDescription>
            </ResponsiveInspectorHeader>
            <ResponsiveInspectorBody data-testid="geom-body">
              <p className="text-sm text-muted-foreground">Body metrics row</p>
            </ResponsiveInspectorBody>
            {showFooter ? (
              <ResponsiveInspectorFooter data-testid="geom-footer">
                <ResponsiveInspectorClose
                  render={<Button variant="outline" data-testid="geom-close" />}
                >
                  Close inspector
                </ResponsiveInspectorClose>
              </ResponsiveInspectorFooter>
            ) : null}
          </ResponsiveInspectorContent>
        </ResponsiveInspector>
      )
    }

    const assertPeekFits = async (
      w: number,
      h: number,
      edge: "bottom" | "top",
      safeBottom = 0,
    ) => {
      await page.viewport(w, h)
      const view = await render(<PeekFixture edge={edge} />)
      try {
        const popup = slot("drawer-popup")
        const drawerContent = slot("drawer-content")
        const inner = slot("responsive-inspector-inner")
        const handle = slot("drawer-swipe-handle")
        const body = page.getByTestId("geom-body").element() as HTMLElement
        const footer = page.getByTestId("geom-footer").element() as HTMLElement
        const closeBtn = page.getByTestId("geom-close").element() as HTMLElement
        if (safeBottom > 0) {
          slot("drawer-viewport").style.setProperty(
            "--drawer-keyboard-inset",
            `${safeBottom}px`,
          )
        }
        const target = Math.round(h * 0.3)
        await expect
          .poll(() =>
            edge === "bottom"
              ? Math.abs(
                  window.innerHeight -
                    popup.getBoundingClientRect().top -
                    target,
                )
              : Math.abs(popup.getBoundingClientRect().bottom - target),
          )
          .toBeLessThanOrEqual(4)
        await nextFrames(2)
        expect(drawerContent.scrollHeight).toBeLessThanOrEqual(
          drawerContent.clientHeight + 1,
        )
        expect(closeBtn.getBoundingClientRect().bottom).toBeLessThanOrEqual(
          window.innerHeight - 12,
        )
        if (edge === "top") {
          expect(closeBtn.getBoundingClientRect().bottom).toBeLessThanOrEqual(
            handle.getBoundingClientRect().top,
          )
        }
        const bodyStyle = getComputedStyle(body)
        expect(
          body.clientHeight -
            parseCssPx(bodyStyle.paddingTop) -
            parseCssPx(bodyStyle.paddingBottom),
        ).toBeGreaterThan(0)
        expect(getComputedStyle(inner).overflowY).toBe("visible")
        expect(parseCssPx(getComputedStyle(inner).rowGap)).toBe(0)
        expect(parseCssPx(getComputedStyle(footer).paddingTop)).toBe(8)
        expect(handle.getBoundingClientRect().height).toBe(20)
      } finally {
        await view.unmount()
      }
    }

    await assertPeekFits(390, 844, "bottom", 34)
    await assertPeekFits(375, 667, "bottom")
    await assertPeekFits(640, 844, "bottom")
    await assertPeekFits(1280, 800, "bottom")
    await assertPeekFits(390, 844, "top")

    await page.viewport(390, 844)
    const contrastView = await render(
      <PeekFixture edge="bottom" showFooter={false} />,
    )
    try {
      await nextFrames(3)
      const body = page.getByTestId("geom-body").element() as HTMLElement
      expect(parseCssPx(getComputedStyle(body).paddingBottom)).toBe(16)
      assertHandleContrast(slot("drawer-popup"), slot("drawer-swipe-handle"))
      document.documentElement.classList.add("dark")
      await nextFrames(2)
      assertHandleContrast(slot("drawer-popup"), slot("drawer-swipe-handle"))
    } finally {
      document.documentElement.classList.remove("dark")
      await contrastView.unmount()
    }

    await page.viewport(844, 390)
    const landscapeView = await render(<PeekFixture edge="bottom" />)
    try {
      const popup = slot("drawer-popup")
      const cycleBtn = page.getByTestId("geom-cycle-btn")
      const visibleH = () =>
        window.innerHeight - popup.getBoundingClientRect().top
      await expect
        .poll(() => Math.abs(visibleH() - 390 * 0.3))
        .toBeLessThanOrEqual(4)
      const h0 = visibleH()
      await cycleBtn.click()
      await expect.element(cycleBtn).toHaveTextContent("Snap 0.6")
      await expect
        .poll(() => Math.abs(visibleH() - 390 * 0.6))
        .toBeLessThanOrEqual(4)
      const h1 = visibleH()
      await cycleBtn.click()
      await expect.element(cycleBtn).toHaveTextContent("Snap 1")
      await expect
        .poll(() => parseCssPx(getComputedStyle(popup).paddingBottom))
        .toBeLessThanOrEqual(2)
      await expect
        .poll(() => Math.abs(visibleH() - (390 - 96)))
        .toBeLessThanOrEqual(4)
      expect(h0).toBeLessThan(h1)
      expect(h1).toBeLessThan(visibleH())
    } finally {
      await landscapeView.unmount()
    }

    await page.viewport(390, 844)
    for (const edge of ["left", "right"] as const) {
      const sideView = await render(
        <PeekFixture edge={edge} showCloseButton={true} />,
      )
      try {
        await nextFrames(4)
        const handle = slot("drawer-swipe-handle")
        const closeBtn = page
          .getByRole("button", { name: "Close", exact: true })
          .element() as HTMLElement
        expect(handle.getBoundingClientRect().width).toBe(12)
        if (edge === "left") {
          expect(closeBtn.getBoundingClientRect().right).toBeLessThanOrEqual(
            handle.getBoundingClientRect().left,
          )
        }
      } finally {
        await sideView.unmount()
      }
    }
  })
})
