import { useRef, useState } from "react"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import {
  ResponsivePickerFooter,
  ResponsivePickerFrame,
  ResponsivePickerHeader,
  ResponsivePickerScrollBody,
  useTouchSafeInitialFocus,
} from "@/components/ui/responsive-picker-frame"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  toDrawerSwipeDirection,
  type EdgeDirection,
} from "@/lib/responsive-engine"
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

async function dispatchTouchTap(element: HTMLElement): Promise<void> {
  const rect = element.getBoundingClientRect()
  const x = Math.round(rect.left + rect.width / 2)
  const y = Math.round(rect.top + rect.height / 2)

  const session = cdp()
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x, y, id: 1 }],
  })
  await nextFrames(1)
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
}

async function dispatchVerticalSwipeDown(element: HTMLElement): Promise<void> {
  const rect = element.getBoundingClientRect()
  const startX = Math.round(rect.left + rect.width / 2)
  const startY = Math.round(rect.top + Math.min(48, rect.height / 2))
  const endY = Math.round(startY + 260)

  const session = cdp()
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: startX, y: startY, id: 1 }],
  })

  const steps = 8
  for (let i = 1; i <= steps; i += 1) {
    const y = Math.round(startY + ((endY - startY) * i) / steps)
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: startX, y, id: 1 }],
    })
    await nextFrames(1)
  }

  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

const ITEMS = Array.from({ length: 40 }, (_, i) => `Option ${i + 1}`)

function DrawerPickerFrameHarness({
  edge = "bottom",
  showFooter = true,
  defaultOpen = false,
  keyboardInsetPx,
}: {
  readonly edge?: EdgeDirection
  readonly showFooter?: boolean
  readonly defaultOpen?: boolean
  readonly keyboardInsetPx?: number
}) {
  const [open, setOpen] = useState(defaultOpen)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const popupRef = useRef<HTMLDivElement | null>(null)

  const initialFocus = useTouchSafeInitialFocus(inputRef, popupRef)

  return (
    <div
      data-testid="drawer-state"
      data-open={String(open)}
      style={
        keyboardInsetPx !== undefined
          ? ({
              "--drawer-keyboard-inset": `${keyboardInsetPx}px`,
            } as React.CSSProperties)
          : undefined
      }
    >
      <Drawer
        open={open}
        onOpenChange={setOpen}
        swipeDirection={toDrawerSwipeDirection(edge)}
      >
        <DrawerTrigger render={<Button data-testid="drawer-trigger" />}>
          Open Drawer Picker
        </DrawerTrigger>
        <DrawerPrimitive.VirtualKeyboardProvider>
          <DrawerContent
            ref={popupRef}
            initialFocus={initialFocus}
            style={
              keyboardInsetPx !== undefined
                ? ({
                    "--drawer-keyboard-inset": `${keyboardInsetPx}px`,
                  } as React.CSSProperties)
                : undefined
            }
          >
            <ResponsivePickerFrame surface="drawer" edge={edge}>
              <ResponsivePickerHeader>
                <DrawerHeader>
                  <DrawerTitle>Choose an item</DrawerTitle>
                  <DrawerDescription>
                    Filter options or swipe down to dismiss.
                  </DrawerDescription>
                </DrawerHeader>
                <div className="px-4 py-2">
                  <input
                    ref={inputRef}
                    type="text"
                    aria-label="Search options"
                    placeholder="Search..."
                    data-testid="picker-search-input"
                    data-base-ui-swipe-ignore=""
                    className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm"
                  />
                </div>
              </ResponsivePickerHeader>
              <ResponsivePickerScrollBody data-testid="picker-scroll-body">
                <ul className="flex flex-col gap-1 px-4 py-2">
                  {ITEMS.map((label) => (
                    <li key={label}>
                      <button
                        type="button"
                        className="flex min-h-11 w-full items-center rounded-md px-2 text-left text-sm"
                      >
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
              </ResponsivePickerScrollBody>
              {showFooter ? (
                <ResponsivePickerFooter
                  data-testid="picker-footer"
                  className="flex items-center justify-end gap-2 border-t border-border px-4 pt-2"
                >
                  <Button
                    type="button"
                    onClick={() => {
                      setOpen(false)
                    }}
                  >
                    Done
                  </Button>
                </ResponsivePickerFooter>
              ) : null}
            </ResponsivePickerFrame>
          </DrawerContent>
        </DrawerPrimitive.VirtualKeyboardProvider>
      </Drawer>
    </div>
  )
}

function SheetPickerFrameHarness({
  edge = "right",
  showFooter = true,
  defaultOpen = true,
}: {
  readonly edge?: EdgeDirection
  readonly showFooter?: boolean
  readonly defaultOpen?: boolean
}) {
  return (
    <Sheet defaultOpen={defaultOpen}>
      <SheetTrigger render={<Button data-testid="sheet-trigger" />}>
        Open Sheet Picker
      </SheetTrigger>
      <SheetContent side={edge} className="max-h-dvh gap-0 overflow-hidden p-0">
        <ResponsivePickerFrame
          surface="sheet"
          edge={edge}
          data-testid="sheet-picker-frame"
        >
          <ResponsivePickerHeader>
            <SheetHeader>
              <SheetTitle>Sheet Picker</SheetTitle>
              <SheetDescription>
                Scrollable options inside Sheet.
              </SheetDescription>
            </SheetHeader>
          </ResponsivePickerHeader>
          <ResponsivePickerScrollBody data-testid="sheet-scroll-body">
            <ul className="flex flex-col gap-1 px-4 py-2">
              {ITEMS.map((label) => (
                <li key={label}>
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center rounded-md px-2 text-left text-sm"
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </ResponsivePickerScrollBody>
          {showFooter ? (
            <ResponsivePickerFooter
              data-testid="sheet-footer"
              className="flex items-center justify-end border-t border-border px-4 pt-2"
            >
              <Button type="button">Apply</Button>
            </ResponsivePickerFooter>
          ) : null}
        </ResponsivePickerFrame>
      </SheetContent>
    </Sheet>
  )
}

describe("responsive-picker-frame in real Chromium", () => {
  it("createTouchSafeInitialFocus focuses targetRef on keyboard/mouse open and popupRef on touch open", async () => {
    await page.viewport(390, 844)
    const view = await render(<DrawerPickerFrameHarness />)

    const trigger = page.getByTestId("drawer-trigger").element() as HTMLElement

    // 1. Keyboard open -> focuses inner search input (targetRef).
    trigger.focus()
    await userEvent.keyboard("{Enter}")
    await expect
      .poll(
        () =>
          document.activeElement?.getAttribute("data-testid") ===
          "picker-search-input",
        { timeout: 2000 },
      )
      .toBe(true)

    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () =>
          page.getByTestId("drawer-state").element().getAttribute("data-open"),
        { timeout: 2000 },
      )
      .toBe("false")

    // 2. Mouse click open -> focuses inner search input (targetRef).
    await page.getByTestId("drawer-trigger").click()
    await expect
      .poll(
        () =>
          document.activeElement?.getAttribute("data-testid") ===
          "picker-search-input",
        { timeout: 2000 },
      )
      .toBe(true)

    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () =>
          page.getByTestId("drawer-state").element().getAttribute("data-open"),
        { timeout: 2000 },
      )
      .toBe("false")

    // 3. Touch tap open -> focuses popupRef (NOT the search input, avoiding software keyboard pop-up).
    const session = cdp()
    await session.send("Emulation.setDeviceMetricsOverride", {
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      mobile: true,
    })
    await session.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    })

    await dispatchTouchTap(trigger)
    await expect
      .poll(
        () =>
          page.getByTestId("drawer-state").element().getAttribute("data-open"),
        { timeout: 2000 },
      )
      .toBe("true")
    await nextFrames(4)
    expect(document.activeElement?.getAttribute("data-slot")).toBe(
      "drawer-popup",
    )
    expect(document.activeElement?.getAttribute("data-testid")).not.toBe(
      "picker-search-input",
    )

    // Verify Zone 1 touch input sizing is 16px (text-base) under coarse pointer!
    const inputEl = page
      .getByTestId("picker-search-input")
      .element() as HTMLElement
    expect(getComputedStyle(inputEl).fontSize).toBe("16px")

    await view.unmount()
  })

  it("scrolls Zone 2 with overscroll-contain without blocking Drawer swipe, while swipe-ignoring Zone 1 input", async () => {
    await page.viewport(390, 700)
    const session = cdp()
    await session.send("Emulation.setTouchEmulationEnabled", {
      enabled: true,
      maxTouchPoints: 5,
    })

    const view = await render(<DrawerPickerFrameHarness defaultOpen />)
    const stateEl = page.getByTestId("drawer-state")
    const scrollBody = page
      .getByTestId("picker-scroll-body")
      .element() as HTMLElement
    const searchInput = page
      .getByTestId("picker-search-input")
      .element() as HTMLElement

    await nextFrames(4)

    // Verify Zone 2 CSS contract & real overflow scrolling.
    const bodyStyle = getComputedStyle(scrollBody)
    expect(bodyStyle.overflowY).toBe("auto")
    expect(bodyStyle.overscrollBehaviorY).toBe("contain")
    expect(bodyStyle.touchAction).toBe("auto")
    expect(scrollBody.scrollHeight).toBeGreaterThan(scrollBody.clientHeight)

    scrollBody.scrollTop = 120
    expect(scrollBody.scrollTop).toBeGreaterThan(0)
    scrollBody.scrollTop = 0

    // Swipe starting on Zone 1 input with data-base-ui-swipe-ignore does NOT dismiss Drawer.
    await dispatchVerticalSwipeDown(searchInput)
    await nextFrames(6)
    await expect.element(stateEl).toHaveAttribute("data-open", "true")

    // Swipe starting on Zone 2 scroll body (at scrollTop=0) DOES dismiss Drawer!
    await dispatchVerticalSwipeDown(scrollBody)
    await expect
      .poll(() => stateEl.element().getAttribute("data-open"), {
        timeout: 2000,
      })
      .toBe("false")

    await view.unmount()
  })

  it("clears --drawer-keyboard-inset on bottom Drawer Zone 3, falls back to Zone 2 via :has() without footer, and gates off on lateral Drawers", async () => {
    await page.viewport(390, 844)

    // 1. Bottom Drawer WITH Zone 3 footer -> footer clears keyboard inset; Zone 2 does NOT double-pad.
    const withFooterView = await render(
      <DrawerPickerFrameHarness
        edge="bottom"
        showFooter
        defaultOpen
        keyboardInsetPx={220}
      />,
    )
    await nextFrames(4)
    const footerEl = page.getByTestId("picker-footer").element() as HTMLElement
    const bodyWithFooter = page
      .getByTestId("picker-scroll-body")
      .element() as HTMLElement

    expect(
      Number.parseFloat(getComputedStyle(footerEl).paddingBottom),
    ).toBeGreaterThanOrEqual(220)
    expect(
      Number.parseFloat(getComputedStyle(bodyWithFooter).paddingBottom),
    ).toBe(0)

    const drawerAxe = await runAxe()
    expect(drawerAxe.violations).toEqual([])
    await withFooterView.unmount()

    // 2. Bottom Drawer WITHOUT Zone 3 footer -> Zone 2 falls back via :has() to clear keyboard inset.
    const withoutFooterView = await render(
      <DrawerPickerFrameHarness
        edge="bottom"
        showFooter={false}
        defaultOpen
        keyboardInsetPx={220}
      />,
    )
    await nextFrames(4)
    const bodyWithoutFooter = page
      .getByTestId("picker-scroll-body")
      .element() as HTMLElement
    expect(
      Number.parseFloat(getComputedStyle(bodyWithoutFooter).paddingBottom),
    ).toBeGreaterThanOrEqual(220)
    await withoutFooterView.unmount()

    // 3. Lateral Drawer (edge="right") -> keyboard inset clearance is CSS-gated OFF.
    const lateralView = await render(
      <DrawerPickerFrameHarness
        edge="right"
        showFooter
        defaultOpen
        keyboardInsetPx={220}
      />,
    )
    await nextFrames(4)
    const lateralFooter = page
      .getByTestId("picker-footer")
      .element() as HTMLElement
    expect(
      Number.parseFloat(getComputedStyle(lateralFooter).paddingBottom),
    ).toBe(0)
    await lateralView.unmount()
  })

  it("enforces max-h-dvh overflow-hidden and pinned 3-zone scrolling on Sheet with zero axe violations", async () => {
    await page.viewport(768, 600)
    const view = await render(<SheetPickerFrameHarness edge="right" />)
    await nextFrames(4)

    const frameEl = page
      .getByTestId("sheet-picker-frame")
      .element() as HTMLElement
    const scrollBody = page
      .getByTestId("sheet-scroll-body")
      .element() as HTMLElement
    const footerEl = page.getByTestId("sheet-footer").element() as HTMLElement

    const frameStyle = getComputedStyle(frameEl)
    expect(frameStyle.overflowY).toBe("hidden")
    expect(frameEl.getBoundingClientRect().height).toBeLessThanOrEqual(600)
    expect(scrollBody.scrollHeight).toBeGreaterThan(scrollBody.clientHeight)
    expect(footerEl.getBoundingClientRect().bottom).toBeLessThanOrEqual(601)

    const sheetAxe = await runAxe()
    expect(sheetAxe.violations).toEqual([])
    await view.unmount()
  })
})
