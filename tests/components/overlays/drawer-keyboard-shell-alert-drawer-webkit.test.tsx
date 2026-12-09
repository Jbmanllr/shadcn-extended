import { StrictMode, useState, type CSSProperties } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  AlertDrawer,
  AlertDrawerAction,
  AlertDrawerCancel,
  AlertDrawerContent,
  AlertDrawerDescription,
  AlertDrawerFooter,
  AlertDrawerHeader,
  AlertDrawerTitle,
  AlertDrawerTrigger,
} from "@/components/ui/alert-drawer"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerClose,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  DrawerKeyboardShell,
  DrawerKeyboardShellBody,
} from "@/components/ui/drawer-keyboard-shell"
import { Input } from "@/components/ui/input"
import type { EdgeDirection } from "@/lib/runtime-primitives"

import { runAxe } from "../../setup/axe"
import {
  dispatchPointerDragFromPoint,
  dispatchTouchDrag,
  dispatchTouchTap,
  emulateReducedMotion,
  emulateSafeAreaInsets,
  expectFocusRingUnclipped,
  getTransformTranslate,
  nextFrames,
  resetEmulation,
  supportsCdp,
  waitForNoEndingOverlays,
} from "../../setup/browser-helpers"

function edgeToSwipeDirection(
  edge: EdgeDirection,
): "down" | "up" | "left" | "right" {
  switch (edge) {
    case "top":
      return "up"
    case "left":
      return "left"
    case "right":
      return "right"
    default:
      return "down"
  }
}

function getSwipeVector(edge: EdgeDirection): {
  readonly dx: number
  readonly dy: number
} {
  switch (edge) {
    case "top":
      return { dx: 0, dy: -160 }
    case "left":
      return { dx: -160, dy: 0 }
    case "right":
      return { dx: 160, dy: 0 }
    default:
      return { dx: 0, dy: 160 }
  }
}

async function dispatchCrossEngineDrag(
  element: HTMLElement,
  dx: number,
  dy: number,
  pointerType: "mouse" | "touch",
  onMidDrag: () => void,
): Promise<void> {
  const rect = element.getBoundingClientRect()
  const startX = rect.left + rect.width / 2
  const startY = rect.top + rect.height / 2

  if (supportsCdp()) {
    if (pointerType === "touch") {
      await dispatchTouchDrag(element, dx, dy, {
        steps: 6,
        enableTouch: true,
        settleFrames: 2,
        onMidDrag,
      })
    } else {
      await dispatchPointerDragFromPoint(startX, startY, dx, dy, {
        steps: 6,
        settleFrames: 2,
        onMidDrag,
      })
    }
    return
  }

  const steps = 6
  const midStep = Math.floor(steps / 2)
  element.dispatchEvent(
    new PointerEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: 1,
      pointerType,
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: startX,
      clientY: startY,
    }),
  )
  for (let i = 1; i <= steps; i += 1) {
    element.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        cancelable: true,
        composed: true,
        pointerId: 1,
        pointerType,
        isPrimary: true,
        button: 0,
        buttons: 1,
        clientX: startX + (dx * i) / steps,
        clientY: startY + (dy * i) / steps,
      }),
    )
    await nextFrames(1)
    if (i === midStep) {
      onMidDrag()
    }
  }
  element.dispatchEvent(
    new PointerEvent("pointerup", {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: 1,
      pointerType,
      isPrimary: true,
      button: 0,
      buttons: 0,
      clientX: startX + dx,
      clientY: startY + dy,
    }),
  )
  await nextFrames(2)
}

async function dispatchCrossEngineTouchTap(
  element: HTMLElement,
): Promise<void> {
  if (supportsCdp()) {
    await dispatchTouchTap(element, { enableTouch: true, settleFrames: 3 })
    return
  }
  const rect = element.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  element.dispatchEvent(
    new PointerEvent("pointerdown", {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: 1,
      pointerType: "touch",
      isPrimary: true,
      button: 0,
      buttons: 1,
      clientX: x,
      clientY: y,
    }),
  )
  element.dispatchEvent(
    new PointerEvent("pointerup", {
      bubbles: true,
      cancelable: true,
      composed: true,
      pointerId: 1,
      pointerType: "touch",
      isPrimary: true,
      button: 0,
      buttons: 0,
      clientX: x,
      clientY: y,
    }),
  )
  element.dispatchEvent(
    new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      composed: true,
      detail: 1,
      clientX: x,
      clientY: y,
    }),
  )
  await nextFrames(3)
}

afterEach(async () => {
  await resetEmulation()
  await waitForNoEndingOverlays()
})

describe("DrawerKeyboardShell", () => {
  it("applies bottom keyboard/safe-area inset, deduplicates picker frames, gates non-bottom edges, and preserves #12665", async () => {
    await page.viewport(390, 844)

    function ShellHarness({
      edge,
      omitEdgeProp = false,
      withPickerFrame = false,
      useFunctionChildren = false,
      customBottomInset,
    }: {
      readonly edge: EdgeDirection
      readonly omitEdgeProp?: boolean
      readonly withPickerFrame?: boolean
      readonly useFunctionChildren?: boolean
      readonly customBottomInset?: string
    }) {
      const [open, setOpen] = useState(false)
      return (
        <StrictMode>
          <Drawer
            open={open}
            onOpenChange={setOpen}
            swipeDirection={edgeToSwipeDirection(edge)}
          >
            <DrawerTrigger render={<Button variant="outline" />}>
              Open keyboard shell ({edge})
            </DrawerTrigger>
            <DrawerKeyboardShell
              edge={omitEdgeProp ? undefined : edge}
              style={
                customBottomInset !== undefined
                  ? ({
                      "--responsive-overlay-bottom-inset": customBottomInset,
                    } as CSSProperties)
                  : undefined
              }
            >
              {useFunctionChildren ? (
                ({ edge: resolvedEdge, surface }) => (
                  <>
                    <DrawerHeader>
                      <DrawerTitle>Function child ({resolvedEdge})</DrawerTitle>
                      <DrawerDescription>Surface: {surface}</DrawerDescription>
                    </DrawerHeader>
                    <DrawerKeyboardShellBody>
                      <Input aria-label="Function child note" />
                    </DrawerKeyboardShellBody>
                    <DrawerFooter>
                      <DrawerClose render={<Button variant="outline" />}>
                        Close shell
                      </DrawerClose>
                    </DrawerFooter>
                  </>
                )
              ) : withPickerFrame ? (
                <div data-responsive-picker-frame="" className="p-4">
                  <DrawerTitle>Picker frame drawer</DrawerTitle>
                  <DrawerDescription>Single inset owner</DrawerDescription>
                  <Input aria-label="Picker search" />
                  <DrawerClose render={<Button variant="outline" />}>
                    Close shell
                  </DrawerClose>
                </div>
              ) : (
                <>
                  <DrawerHeader>
                    <DrawerTitle>Keyboard shell ({edge})</DrawerTitle>
                    <DrawerDescription>
                      Maintains clearance above virtual keyboard.
                    </DrawerDescription>
                  </DrawerHeader>
                  <DrawerKeyboardShellBody>
                    <Input aria-label="Profile note" />
                  </DrawerKeyboardShellBody>
                  <DrawerFooter>
                    <DrawerClose render={<Button variant="outline" />}>
                      Close shell
                    </DrawerClose>
                  </DrawerFooter>
                </>
              )}
            </DrawerKeyboardShell>
          </Drawer>
        </StrictMode>
      )
    }

    // 1. Bottom edge with element children + Chromium #12665 transition check + axe + focus ring.
    const bottomView = await render(<ShellHarness edge="bottom" />)
    await page
      .getByRole("button", { name: "Open keyboard shell (bottom)" })
      .click()

    const popup = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )
    expect(popup).not.toBeNull()
    expect(popup?.getAttribute("data-surface")).toBe("drawer")
    expect(popup?.getAttribute("data-edge")).toBe("bottom")

    await nextFrames(4)

    const viewport = document.querySelector<HTMLElement>(
      '[data-slot="drawer-viewport"]',
    )
    const inner = document.querySelector<HTMLElement>(
      '[data-slot="drawer-keyboard-shell-inner"]',
    )
    expect(viewport).not.toBeNull()
    expect(inner).not.toBeNull()

    viewport!.style.setProperty("--drawer-keyboard-inset", "210px")
    await nextFrames(2)
    expect(getComputedStyle(inner!).paddingBottom).toBe("210px")

    if (supportsCdp()) {
      viewport!.style.setProperty("--drawer-keyboard-inset", "0px")
      await emulateSafeAreaInsets({ bottom: 34 })
      expect(getComputedStyle(inner!).paddingBottom).toBe("34px")
      await emulateSafeAreaInsets({ bottom: 0 })
      viewport!.style.setProperty("--drawer-keyboard-inset", "210px")
      await nextFrames(2)
      expect(getComputedStyle(inner!).paddingBottom).toBe("210px")
    }

    const inputEl = document.querySelector<HTMLElement>(
      'input[aria-label="Profile note"]',
    )
    expect(inputEl).not.toBeNull()
    inputEl!.focus()
    expectFocusRingUnclipped(inputEl!)

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    const closeStart = performance.now()
    await page.getByRole("button", { name: "Close shell" }).click()
    let endingTransitionProperty = ""
    await expect
      .poll(() => {
        const endingPopup = document.querySelector<HTMLElement>(
          '[data-slot="drawer-popup"][data-ending-style]',
        )
        if (endingPopup) {
          endingTransitionProperty =
            getComputedStyle(endingPopup).transitionProperty
          return true
        }
        return document.querySelector('[data-slot="drawer-popup"]') === null
      })
      .toBe(true)
    if (endingTransitionProperty !== "") {
      expect(endingTransitionProperty).not.toContain("height")
      expect(endingTransitionProperty).toContain("transform")
      expect(endingTransitionProperty).toContain("opacity")
      expect(endingTransitionProperty).toContain("filter")
    }
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    expect(performance.now() - closeStart).toBeLessThan(2500)
    await bottomView.unmount()

    // 2. Single-owner [data-responsive-picker-frame] deduplication zeros shell padding-bottom.
    const pickerView = await render(
      <ShellHarness edge="bottom" withPickerFrame />,
    )
    await page
      .getByRole("button", { name: "Open keyboard shell (bottom)" })
      .click()
    await nextFrames(4)
    document
      .querySelector<HTMLElement>('[data-slot="drawer-viewport"]')!
      .style.setProperty("--drawer-keyboard-inset", "210px")
    await nextFrames(2)
    expect(
      getComputedStyle(
        document.querySelector<HTMLElement>(
          '[data-slot="drawer-keyboard-shell-inner"]',
        )!,
      ).paddingBottom,
    ).toBe("0px")
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    await pickerView.unmount()

    // 3. Explicit --responsive-overlay-bottom-inset consumer override wins on bottom edge.
    const overrideView = await render(
      <ShellHarness edge="bottom" customBottomInset="24px" />,
    )
    await page
      .getByRole("button", { name: "Open keyboard shell (bottom)" })
      .click()
    await nextFrames(4)
    document
      .querySelector<HTMLElement>('[data-slot="drawer-viewport"]')!
      .style.setProperty("--drawer-keyboard-inset", "210px")
    await nextFrames(2)
    expect(
      getComputedStyle(
        document.querySelector<HTMLElement>(
          '[data-slot="drawer-keyboard-shell-inner"]',
        )!,
      ).paddingBottom,
    ).toBe("24px")
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    await overrideView.unmount()

    // 4. Lateral right edge (including omitted edge prop inferring swipeDirection="right") gates keyboard inset.
    const rightView = await render(<ShellHarness edge="right" omitEdgeProp />)
    await page
      .getByRole("button", { name: "Open keyboard shell (right)" })
      .click()
    await nextFrames(4)
    document
      .querySelector<HTMLElement>('[data-slot="drawer-viewport"]')!
      .style.setProperty("--drawer-keyboard-inset", "210px")
    await nextFrames(2)
    expect(
      getComputedStyle(
        document.querySelector<HTMLElement>(
          '[data-slot="drawer-keyboard-shell-inner"]',
        )!,
      ).paddingBottom,
    ).toBe("0px")
    if (supportsCdp()) {
      await emulateSafeAreaInsets({ bottom: 34 })
      expect(
        getComputedStyle(
          document.querySelector<HTMLElement>(
            '[data-slot="drawer-keyboard-shell-inner"]',
          )!,
        ).paddingBottom,
      ).toBe("34px")
      await emulateSafeAreaInsets({ bottom: 0 })
    }
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    await rightView.unmount()

    // 5. Top edge stays at 0px even with --drawer-keyboard-inset set.
    const topView = await render(<ShellHarness edge="top" />)
    await page
      .getByRole("button", { name: "Open keyboard shell (top)" })
      .click()
    await nextFrames(4)
    document
      .querySelector<HTMLElement>('[data-slot="drawer-viewport"]')!
      .style.setProperty("--drawer-keyboard-inset", "210px")
    await nextFrames(2)
    expect(
      getComputedStyle(
        document.querySelector<HTMLElement>(
          '[data-slot="drawer-keyboard-shell-inner"]',
        )!,
      ).paddingBottom,
    ).toBe("0px")
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    await topView.unmount()

    // 6. Function children parity receives { edge, surface } and inherits keyboard inset clearance.
    const fnView = await render(
      <ShellHarness edge="bottom" useFunctionChildren />,
    )
    await page
      .getByRole("button", { name: "Open keyboard shell (bottom)" })
      .click()
    await expect
      .element(page.getByRole("heading", { name: "Function child (bottom)" }))
      .toBeVisible()
    await nextFrames(4)
    document
      .querySelector<HTMLElement>('[data-slot="drawer-viewport"]')!
      .style.setProperty("--drawer-keyboard-inset", "180px")
    await nextFrames(2)
    expect(
      getComputedStyle(
        document.querySelector<HTMLElement>(
          '[data-slot="drawer-keyboard-shell-inner"]',
        )!,
      ).paddingBottom,
    ).toBe("180px")
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    await fnView.unmount()
  })
})

describe("AlertDrawer", () => {
  it("blocks drag movement, swipe, outside-press, and focus-out across all 4 edges with role=alertdialog", async () => {
    await page.viewport(390, 844)

    for (const edge of ["top", "bottom", "left", "right"] as const) {
      const openChanges: Array<{
        readonly open: boolean
        readonly reason: string
      }> = []

      function FourEdgeHarness() {
        return (
          <StrictMode>
            <AlertDrawer
              edge={edge}
              defaultOpen
              onOpenChange={(nextOpen, details) => {
                openChanges.push({ open: nextOpen, reason: details.reason })
              }}
            >
              <AlertDrawerContent>
                <AlertDrawerHeader>
                  <AlertDrawerTitle>Delete token ({edge})?</AlertDrawerTitle>
                  <AlertDrawerDescription>
                    Swipe and backdrop dismissal are blocked.
                  </AlertDrawerDescription>
                </AlertDrawerHeader>
                <AlertDrawerFooter>
                  <AlertDrawerCancel>Cancel</AlertDrawerCancel>
                  <AlertDrawerAction variant="destructive">
                    Delete
                  </AlertDrawerAction>
                </AlertDrawerFooter>
              </AlertDrawerContent>
            </AlertDrawer>
          </StrictMode>
        )
      }

      const view = await render(<FourEdgeHarness />)
      const dialog = page.getByRole("alertdialog", {
        name: `Delete token (${edge})?`,
      })
      await expect.element(dialog).toBeVisible()

      const popup = document.querySelector<HTMLElement>(
        '[data-slot="drawer-popup"]',
      )
      expect(popup).not.toBeNull()
      expect(popup?.getAttribute("role")).toBe("alertdialog")
      expect(popup?.hasAttribute("data-base-ui-swipe-ignore")).toBe(true)
      expect(popup?.getAttribute("data-edge")).toBe(edge)
      expect(
        document.querySelector('[data-slot="drawer-swipe-handle"]'),
      ).toBeNull()

      // Mobile-first initial mount focuses Cancel first.
      await expect
        .poll(() => document.activeElement?.textContent?.trim())
        .toBe("Cancel")

      await nextFrames(3)

      // 1. Backdrop / outside-press click must not dismiss or invoke onOpenChange.
      const overlay = document.querySelector<HTMLElement>(
        '[data-slot="drawer-overlay"]',
      )
      expect(overlay).not.toBeNull()
      overlay!.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          cancelable: true,
          composed: true,
          pointerType: "mouse",
          isPrimary: true,
          button: 0,
        }),
      )
      overlay!.dispatchEvent(
        new MouseEvent("click", { bubbles: true, cancelable: true }),
      )
      await nextFrames(2)
      expect(openChanges).toEqual([])
      await expect.element(dialog).toBeVisible()

      // 2. Pointer AND touch drags along the edge's dismiss axis produce zero swipe movement/flash.
      const { dx, dy } = getSwipeVector(edge)
      for (const pointerType of ["mouse", "touch"] as const) {
        let sawSwiping = false
        let sawEnding = false
        let sawNonZeroMovement = false
        await dispatchCrossEngineDrag(popup!, dx, dy, pointerType, () => {
          if (popup!.hasAttribute("data-swiping")) {
            sawSwiping = true
          }
          if (popup!.hasAttribute("data-ending-style")) {
            sawEnding = true
          }
          const style = getComputedStyle(popup!)
          const mx =
            Number.parseFloat(
              style.getPropertyValue("--drawer-swipe-movement-x"),
            ) || 0
          const my =
            Number.parseFloat(
              style.getPropertyValue("--drawer-swipe-movement-y"),
            ) || 0
          if (Math.abs(mx) > 0.5 || Math.abs(my) > 0.5) {
            sawNonZeroMovement = true
          }
        })
        expect(sawSwiping).toBe(false)
        expect(sawEnding).toBe(false)
        expect(sawNonZeroMovement).toBe(false)
        expect(openChanges).toEqual([])
        await expect.element(dialog).toBeVisible()
      }

      // 3. focus-out from popup must not dismiss.
      popup!.dispatchEvent(
        new FocusEvent("focusout", {
          bubbles: true,
          relatedTarget: document.body,
        }),
      )
      await nextFrames(2)
      expect(openChanges).toEqual([])
      await expect.element(dialog).toBeVisible()

      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
        .toBeNull()
      expect(openChanges).toEqual([{ open: false, reason: "escape-key" }])
      await view.unmount()
    }
  })

  it("focuses Cancel first on keyboard/mouse, popup on touch, honors Escape cancellation, passes axe, and syncs reduced-motion CSS", async () => {
    await page.viewport(390, 844)

    function FocusAndEscapeHarness({
      blockEscape = false,
      disableCancel = false,
    }: {
      readonly blockEscape?: boolean
      readonly disableCancel?: boolean
    }) {
      const [open, setOpen] = useState(false)
      return (
        <StrictMode>
          <div data-slot="alert-dialog-overlay" className="hidden" />
          <AlertDrawer
            edge="bottom"
            open={open}
            onOpenChange={(nextOpen, details) => {
              if (!nextOpen && blockEscape && details.reason === "escape-key") {
                details.cancel()
                return
              }
              setOpen(nextOpen)
            }}
          >
            <AlertDrawerTrigger render={<Button variant="outline" />}>
              Open alert drawer
            </AlertDrawerTrigger>
            <AlertDrawerContent>
              <AlertDrawerHeader>
                <AlertDrawerTitle>Purge cluster?</AlertDrawerTitle>
                <AlertDrawerDescription>
                  Irreversible action requiring explicit confirmation.
                </AlertDrawerDescription>
              </AlertDrawerHeader>
              <DrawerKeyboardShellBody className="flex flex-col gap-3">
                <Input aria-label="Confirmation input" placeholder="PURGE" />
                <AlertDrawerAction
                  variant="destructive"
                  onClick={() => setOpen(false)}
                >
                  Purge now
                </AlertDrawerAction>
              </DrawerKeyboardShellBody>
              <AlertDrawerFooter>
                <AlertDrawerCancel disabled={disableCancel}>
                  Cancel
                </AlertDrawerCancel>
              </AlertDrawerFooter>
            </AlertDrawerContent>
          </AlertDrawer>
        </StrictMode>
      )
    }

    // 1. Mouse click focuses Cancel first (even behind Input + Action in DOM order), unclipped focus ring, axe clean.
    const view = await render(<FocusAndEscapeHarness />)
    await page.getByRole("button", { name: "Open alert drawer" }).click()
    await expect
      .element(page.getByRole("alertdialog", { name: "Purge cluster?" }))
      .toBeVisible()
    await expect
      .poll(() => document.activeElement?.textContent?.trim())
      .toBe("Cancel")

    await expect
      .poll(() => {
        const popupEl = document.querySelector<HTMLElement>(
          '[data-slot="drawer-popup"]',
        )
        if (!popupEl || popupEl.hasAttribute("data-starting-style")) {
          return false
        }
        const t = getTransformTranslate(popupEl)
        return Math.abs(t.x) < 1 && Math.abs(t.y) < 1
      })
      .toBe(true)

    const cancelEl = document.activeElement as HTMLElement
    expectFocusRingUnclipped(cancelEl)

    const axeResults = await runAxe(document.body)
    expect(axeResults.violations).toEqual([])

    // Reduced-motion parity on Chromium CDP for both alert-dialog-overlay and drawer-popup.
    if (supportsCdp()) {
      await emulateReducedMotion("reduce")
      const overlayProbe = document.querySelector<HTMLElement>(
        '[data-slot="alert-dialog-overlay"]',
      )
      expect(overlayProbe).not.toBeNull()
      expect(getComputedStyle(overlayProbe!).animationDuration).toBe("0s")
      expect(getComputedStyle(overlayProbe!).transitionDuration).toBe("0s")
      const popupEl = document.querySelector<HTMLElement>(
        '[data-slot="drawer-popup"]',
      )
      expect(getComputedStyle(popupEl!).transitionDuration).toBe("0s")
      await emulateReducedMotion("no-preference")
    }

    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()

    // 2. Keyboard Enter on trigger focuses Cancel first.
    const triggerEl = document.querySelector<HTMLElement>(
      '[data-slot="drawer-trigger"]',
    )
    expect(triggerEl).not.toBeNull()
    triggerEl!.focus()
    await userEvent.keyboard("{Enter}")
    await expect
      .element(page.getByRole("alertdialog", { name: "Purge cluster?" }))
      .toBeVisible()
    await expect
      .poll(() => document.activeElement?.textContent?.trim())
      .toBe("Cancel")
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()

    // 3. Touch activation focuses [role="alertdialog"] popup container (not Input or Cancel).
    await dispatchCrossEngineTouchTap(triggerEl!)
    await expect
      .element(page.getByRole("alertdialog", { name: "Purge cluster?" }))
      .toBeVisible()
    await expect
      .poll(() => document.activeElement?.getAttribute("role"))
      .toBe("alertdialog")
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    await view.unmount()

    // 4. Cancelable Escape lock via details.cancel() + disabled Cancel falls back to Action.
    const lockedView = await render(
      <FocusAndEscapeHarness blockEscape disableCancel />,
    )
    await page.getByRole("button", { name: "Open alert drawer" }).click()
    await expect
      .element(page.getByRole("alertdialog", { name: "Purge cluster?" }))
      .toBeVisible()
    await expect
      .poll(() => document.activeElement?.textContent?.trim())
      .toBe("Purge now")

    await userEvent.keyboard("{Escape}")
    await nextFrames(3)
    await expect
      .element(page.getByRole("alertdialog", { name: "Purge cluster?" }))
      .toBeVisible()

    // Explicit Action still closes.
    await page.getByRole("button", { name: "Purge now" }).click()
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    await lockedView.unmount()
  })
})
