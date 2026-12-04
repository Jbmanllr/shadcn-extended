import { useRef, useState } from "react"
import { Drawer as DrawerPrimitive } from "@base-ui/react/drawer"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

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
  SelectionCommitFooter,
  SelectionCommitProvider,
  useSelectionCommit,
} from "@/components/ui/selection-commit"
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
import {
  dispatchTouchDrag,
  dispatchTouchTap,
  dispatchVerticalSwipeDismiss,
  emulateCoarseTouch,
  emulateSafeAreaInsets,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"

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
  bodyClassName,
  footerClassName,
}: {
  readonly edge?: EdgeDirection
  readonly showFooter?: boolean
  readonly defaultOpen?: boolean
  readonly keyboardInsetPx?: number
  readonly bodyClassName?: string
  readonly footerClassName?: string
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
            <ResponsivePickerFrame
              surface="drawer"
              edge={edge}
              data-testid="drawer-picker-frame"
            >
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
              <ResponsivePickerScrollBody
                data-testid="picker-scroll-body"
                className={bodyClassName}
              >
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
                  className={
                    footerClassName ??
                    "flex items-center justify-end gap-2 border-t border-border px-4 pt-2"
                  }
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
  bodyClassName,
  footerClassName,
}: {
  readonly edge?: EdgeDirection
  readonly showFooter?: boolean
  readonly defaultOpen?: boolean
  readonly bodyClassName?: string
  readonly footerClassName?: string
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
          <ResponsivePickerScrollBody
            data-testid="sheet-scroll-body"
            className={bodyClassName}
          >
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
              className={
                footerClassName ??
                "flex items-center justify-end border-t border-border px-4 pt-2"
              }
            >
              <Button type="button">Apply</Button>
            </ResponsivePickerFooter>
          ) : null}
        </ResponsivePickerFrame>
      </SheetContent>
    </Sheet>
  )
}

function SelectionCommitFooterFrameHarness({
  keyboardInsetPx,
}: {
  readonly keyboardInsetPx: number
}) {
  const commit = useSelectionCommit<string[]>({
    defaultValue: ["a"],
    emptyValue: [],
    surface: "drawer",
    edge: "bottom",
    commitMode: "staged",
  })

  return (
    <div
      style={
        {
          "--drawer-keyboard-inset": `${keyboardInsetPx}px`,
        } as React.CSSProperties
      }
    >
      <SelectionCommitProvider value={commit}>
        <ResponsivePickerFrame
          surface="drawer"
          edge="bottom"
          data-testid="commit-picker-frame"
        >
          <ResponsivePickerScrollBody
            data-testid="commit-scroll-body"
            className="p-4"
          >
            <div>Item</div>
          </ResponsivePickerScrollBody>
          <SelectionCommitFooter data-testid="commit-footer" className="p-4" />
        </ResponsivePickerFrame>
      </SelectionCommitProvider>
    </div>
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
    await emulateCoarseTouch(390, 844, {
      setViewport: false,
      settleFrames: 0,
    })

    await dispatchTouchTap(trigger, { enableTouch: false })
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
    // eslint-disable-next-line no-restricted-syntax -- intentional fixed-distance non-dismissal drag on swipe-ignored input
    await dispatchTouchDrag(searchInput, 0, 260, {
      enableTouch: true,
      maxStartYOffset: 48,
      settleFrames: 0,
    })
    await nextFrames(6)
    await expect.element(stateEl).toHaveAttribute("data-open", "true")

    // Swipe starting on Zone 2 scroll body (at scrollTop=0) DOES dismiss Drawer!
    await dispatchVerticalSwipeDismiss(scrollBody)
    await expect
      .poll(() => stateEl.element().getAttribute("data-open"), {
        timeout: 2000,
      })
      .toBe("false")

    await view.unmount()
  })

  it("owns bottom safe-area and keyboard inset on frame while preserving zone p-4, nested isolation, lateral safe-area, and hidden footers", async () => {
    await page.viewport(390, 844)

    // 1. Bottom Drawer WITH footer + consumer p-4 + 220px keyboard inset -> frame owns 220px; body & footer retain 16px without double-padding.
    const withFooterView = await render(
      <DrawerPickerFrameHarness
        edge="bottom"
        showFooter
        defaultOpen
        keyboardInsetPx={220}
        bodyClassName="p-4"
        footerClassName="flex items-center justify-end gap-2 border-t border-border p-4"
      />,
    )
    await nextFrames(4)
    const frameWithFooter = page
      .getByTestId("drawer-picker-frame")
      .element() as HTMLElement
    const footerEl = page.getByTestId("picker-footer").element() as HTMLElement
    const bodyWithFooter = page
      .getByTestId("picker-scroll-body")
      .element() as HTMLElement

    expect(
      Number.parseFloat(getComputedStyle(frameWithFooter).paddingBottom),
    ).toBe(220)
    expect(Number.parseFloat(getComputedStyle(footerEl).paddingBottom)).toBe(16)
    expect(
      Number.parseFloat(getComputedStyle(bodyWithFooter).paddingBottom),
    ).toBe(16)

    const drawerAxe = await runAxe()
    expect(drawerAxe.violations).toEqual([])
    await withFooterView.unmount()

    // 2. Bottom Drawer WITHOUT footer + 34px & 220px insets + consumer p-4 -> frame owns inset; scroll body retains full 16px p-4.
    const withoutFooterView = await render(
      <DrawerPickerFrameHarness
        edge="bottom"
        showFooter={false}
        defaultOpen
        keyboardInsetPx={34}
        bodyClassName="p-4"
      />,
    )
    await nextFrames(4)
    const frameWithoutFooter = page
      .getByTestId("drawer-picker-frame")
      .element() as HTMLElement
    const bodyWithoutFooter = page
      .getByTestId("picker-scroll-body")
      .element() as HTMLElement
    expect(
      Number.parseFloat(getComputedStyle(frameWithoutFooter).paddingBottom),
    ).toBe(34)
    expect(
      Number.parseFloat(getComputedStyle(bodyWithoutFooter).paddingBottom),
    ).toBe(16)
    await withoutFooterView.unmount()

    // 3. Full-height lateral Drawers (right & left): keyboard inset is CSS-gated OFF (0px), while 34px safe-area-inset-bottom applies cleanly (and edge="top" stays 0px).
    for (const lateralEdge of ["right", "left"] as const) {
      const lateralView = await render(
        <DrawerPickerFrameHarness
          edge={lateralEdge}
          showFooter
          defaultOpen
          keyboardInsetPx={220}
          footerClassName="flex items-center justify-end gap-2 border-t border-border p-4"
        />,
      )
      await nextFrames(4)
      const lateralFrame = page
        .getByTestId("drawer-picker-frame")
        .element() as HTMLElement
      const lateralFooter = page
        .getByTestId("picker-footer")
        .element() as HTMLElement
      expect(
        Number.parseFloat(getComputedStyle(lateralFrame).paddingBottom),
      ).toBe(0)
      expect(
        Number.parseFloat(getComputedStyle(lateralFooter).paddingBottom),
      ).toBe(16)

      await emulateSafeAreaInsets({ bottom: 34 })
      expect(
        Number.parseFloat(getComputedStyle(lateralFrame).paddingBottom),
      ).toBe(34)
      expect(
        Number.parseFloat(getComputedStyle(lateralFooter).paddingBottom),
      ).toBe(16)
      await emulateSafeAreaInsets({ bottom: 0 })
      await lateralView.unmount()
    }

    const topDrawerView = await render(
      <DrawerPickerFrameHarness
        edge="top"
        showFooter={false}
        defaultOpen
        keyboardInsetPx={220}
      />,
    )
    await nextFrames(4)
    await emulateSafeAreaInsets({ bottom: 34 })
    expect(
      Number.parseFloat(
        getComputedStyle(page.getByTestId("drawer-picker-frame").element())
          .paddingBottom,
      ),
    ).toBe(0)
    await emulateSafeAreaInsets({ bottom: 0 })
    await topDrawerView.unmount()

    // 4. Hidden footer (display: none) on Sheet with simulated 34px safe-area + consumer p-4 on body.
    await emulateSafeAreaInsets({ bottom: 34 })
    const hiddenFooterSheetView = await render(
      <SheetPickerFrameHarness
        edge="right"
        showFooter
        defaultOpen
        bodyClassName="p-4"
        footerClassName="hidden"
      />,
    )
    await nextFrames(4)
    const sheetFrame = page
      .getByTestId("sheet-picker-frame")
      .element() as HTMLElement
    const sheetBody = page
      .getByTestId("sheet-scroll-body")
      .element() as HTMLElement
    const sheetFooter = page
      .getByTestId("sheet-footer")
      .element() as HTMLElement
    expect(getComputedStyle(sheetFooter).display).toBe("none")
    expect(Number.parseFloat(getComputedStyle(sheetFrame).paddingBottom)).toBe(
      34,
    )
    expect(Number.parseFloat(getComputedStyle(sheetBody).paddingBottom)).toBe(
      16,
    )
    await hiddenFooterSheetView.unmount()

    // 5. SelectionCommitFooter with consumer className="p-4" retains 16px while frame owns 220px.
    const commitView = await render(
      <SelectionCommitFooterFrameHarness keyboardInsetPx={220} />,
    )
    await nextFrames(2)
    expect(
      Number.parseFloat(
        getComputedStyle(page.getByTestId("commit-picker-frame").element())
          .paddingBottom,
      ),
    ).toBe(220)
    expect(
      Number.parseFloat(
        getComputedStyle(page.getByTestId("commit-scroll-body").element())
          .paddingBottom,
      ),
    ).toBe(16)
    expect(
      Number.parseFloat(
        getComputedStyle(page.getByTestId("commit-footer").element())
          .paddingBottom,
      ),
    ).toBe(16)
    await commitView.unmount()

    // 6. Nested picker frame & zone isolation: outer frame owns 220px; inner native/drawer frames compute 0px (zero variable leakage / zero double padding).
    const nestedView = await render(
      <div
        style={
          {
            "--drawer-keyboard-inset": "220px",
          } as React.CSSProperties
        }
      >
        <ResponsivePickerFrame
          surface="drawer"
          edge="bottom"
          data-testid="outer-picker-frame"
        >
          <ResponsivePickerScrollBody
            data-testid="outer-scroll-body"
            className="p-4"
          >
            <ResponsivePickerFrame
              surface="native"
              data-testid="nested-native-frame"
            >
              <ResponsivePickerScrollBody
                data-testid="nested-native-body"
                className="p-4"
              >
                <div>Nested native</div>
              </ResponsivePickerScrollBody>
            </ResponsivePickerFrame>
            <ResponsivePickerFrame
              surface="drawer"
              edge="bottom"
              data-testid="nested-drawer-frame"
            >
              <ResponsivePickerScrollBody
                data-testid="nested-drawer-body"
                className="p-4"
              >
                <div>Nested drawer</div>
              </ResponsivePickerScrollBody>
            </ResponsivePickerFrame>
          </ResponsivePickerScrollBody>
        </ResponsivePickerFrame>
      </div>,
    )
    await nextFrames(2)
    expect(
      Number.parseFloat(
        getComputedStyle(page.getByTestId("outer-picker-frame").element())
          .paddingBottom,
      ),
    ).toBe(220)
    expect(
      Number.parseFloat(
        getComputedStyle(page.getByTestId("nested-native-frame").element())
          .paddingBottom,
      ),
    ).toBe(0)
    expect(
      Number.parseFloat(
        getComputedStyle(page.getByTestId("nested-drawer-frame").element())
          .paddingBottom,
      ),
    ).toBe(0)
    expect(
      Number.parseFloat(
        getComputedStyle(page.getByTestId("nested-drawer-body").element())
          .paddingBottom,
      ),
    ).toBe(16)
    await emulateSafeAreaInsets({ bottom: 0 })
    await nestedView.unmount()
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
