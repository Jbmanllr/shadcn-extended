import { memo, Profiler, useRef, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { AdaptivePopoverDemo } from "../../../registry/shadcn/examples/overlays/adaptive-popover-demo"
import { sheetSurface } from "@/components/ui/sheet-surface"
import { Button } from "@/components/ui/button"
import {
  AdaptivePopover,
  AdaptivePopoverBody,
  AdaptivePopoverClose,
  AdaptivePopoverContent,
  AdaptivePopoverDescription,
  AdaptivePopoverFooter,
  AdaptivePopoverHeader,
  AdaptivePopoverTitle,
  AdaptivePopoverTrigger,
  type AdaptivePopoverActions,
} from "@/components/ui/adaptive-popover"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"
import { runAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  nextFrames,
  resetEmulation,
  supportsCdp,
  waitForSettledOpacity,
  withHydratedRoot,
} from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("AdaptivePopover in Playwright Chromium", () => {
  it("hydrates SSR renderToString markup cleanly with zero warnings on desktop and mobile", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    await page.viewport(1200, 800)
    const desktopElement = (
      <AdaptivePopover>
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          Hydrate desktop
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent>
          <AdaptivePopoverHeader>
            <AdaptivePopoverTitle>Desktop hydration</AdaptivePopoverTitle>
          </AdaptivePopoverHeader>
          <p>Hydrated body</p>
        </AdaptivePopoverContent>
      </AdaptivePopover>
    )

    await withHydratedRoot(desktopElement, async () => {
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()

      await page.getByRole("button", { name: "Hydrate desktop" }).click()
      await expect
        .element(page.getByRole("dialog", { name: "Desktop hydration" }))
        .toHaveAttribute("data-surface", "popover")
    })

    await page.viewport(390, 844)
    const mobileElement = (
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptivePopover>
          <AdaptivePopoverTrigger render={<Button variant="outline" />}>
            Hydrate mobile
          </AdaptivePopoverTrigger>
          <AdaptivePopoverContent aria-label="Mobile hydration">
            <p>Mobile body</p>
          </AdaptivePopoverContent>
        </AdaptivePopover>
      </ResponsiveProvider>
    )

    await withHydratedRoot(mobileElement, async () => {
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()

      await page.getByRole("button", { name: "Hydrate mobile" }).click()
      await expect
        .element(page.getByRole("dialog", { name: "Mobile hydration" }))
        .toHaveAttribute("data-surface", "drawer")
    })
  })

  it("renders all 3 Surfaces with host data-slot, data-surface, data-edge, nativeButton={false}, and zero axe-core violations", async () => {
    await page.viewport(1200, 800)

    await render(
      <AdaptivePopover
        sheetSurface={sheetSurface}
        responsive={{
          base: "drawer-bottom",
          sm: "sheet-right",
          lg: "popover",
        }}
      >
        <AdaptivePopoverTrigger
          nativeButton={false}
          render={<span role="button" tabIndex={0} />}
        >
          Custom span trigger
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent>
          <AdaptivePopoverHeader>
            <AdaptivePopoverTitle>Quick settings</AdaptivePopoverTitle>
            <AdaptivePopoverDescription>
              Adjust preferences across every Surface.
            </AdaptivePopoverDescription>
          </AdaptivePopoverHeader>
          <AdaptivePopoverBody>
            <p>Settings panel body</p>
          </AdaptivePopoverBody>
          <AdaptivePopoverFooter>
            <AdaptivePopoverClose render={<Button variant="outline" />}>
              Close panel
            </AdaptivePopoverClose>
          </AdaptivePopoverFooter>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )

    const trigger = page.getByRole("button", { name: "Custom span trigger" })
    await expect
      .element(trigger)
      .toHaveAttribute("data-slot", "popover-trigger")
    await expect.element(trigger).toHaveAttribute("data-surface", "popover")
    expect(trigger.element().tagName).toBe("SPAN")

    // Open on Popover (>= lg)
    await trigger.click()
    const popoverDialog = page.getByRole("dialog", { name: "Quick settings" })
    await expect.element(popoverDialog).toBeVisible()
    await expect
      .element(popoverDialog)
      .toHaveAttribute("data-slot", "popover-content")
    await expect
      .element(popoverDialog)
      .toHaveAttribute("data-surface", "popover")
    expect(
      document.querySelector('[data-slot="popover-header"]'),
    ).not.toBeNull()
    expect(document.querySelector('[data-slot="popover-title"]')).not.toBeNull()
    expect(
      document.querySelector('[data-slot="popover-description"]'),
    ).not.toBeNull()
    expect(document.querySelector('[data-slot="popover-close"]')).not.toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])

    // Resize to Sheet (sm..lg)
    await page.viewport(720, 800)
    const sheetDialog = page.getByRole("dialog", { name: "Quick settings" })
    await expect
      .element(sheetDialog)
      .toHaveAttribute("data-slot", "sheet-content")
    await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(sheetDialog).toHaveAttribute("data-edge", "right")
    expect(document.querySelector('[data-slot="sheet-header"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="sheet-title"]')).not.toBeNull()
    expect(
      document.querySelector('[data-slot="sheet-description"]'),
    ).not.toBeNull()
    expect(document.querySelector('[data-slot="sheet-footer"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="sheet-close"]')).not.toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])

    // Resize to Drawer (< sm)
    await page.viewport(390, 844)
    const drawerDialog = page.getByRole("dialog", { name: "Quick settings" })
    await expect
      .element(drawerDialog)
      .toHaveAttribute("data-slot", "drawer-popup")
    await expect.element(drawerDialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(drawerDialog).toHaveAttribute("data-edge", "bottom")
    expect(document.querySelector('[data-slot="drawer-header"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="drawer-title"]')).not.toBeNull()
    expect(
      document.querySelector('[data-slot="drawer-description"]'),
    ).not.toBeNull()
    expect(document.querySelector('[data-slot="drawer-footer"]')).not.toBeNull()
    expect(document.querySelector('[data-slot="drawer-close"]')).not.toBeNull()
    expect((await runAxe(document.body)).violations).toEqual([])

    // Dismiss via AdaptivePopoverClose -> restores focus to trigger
    await page.getByRole("button", { name: "Close panel" }).click()
    await expect.element(drawerDialog).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()
  })

  it("enforces modal defaults, traps focus on modal popover when AdaptivePopoverClose is mounted, and warns in dev when omitted", async () => {
    await page.viewport(1200, 800)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    let outsideClicks = 0

    // 1. Default popover is non-modal -> outside button remains interactive
    const nonModalView = await render(
      <div>
        <Button onClick={() => (outsideClicks += 1)}>Outside action</Button>
        <AdaptivePopover responsive="md">
          <AdaptivePopoverTrigger render={<Button variant="outline" />}>
            Non-modal trigger
          </AdaptivePopoverTrigger>
          <AdaptivePopoverContent>
            <AdaptivePopoverTitle>Non-modal popover</AdaptivePopoverTitle>
            <Button>Inside button</Button>
          </AdaptivePopoverContent>
        </AdaptivePopover>
      </div>,
    )

    await page.getByRole("button", { name: "Non-modal trigger" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Non-modal popover" }))
      .toBeVisible()
    await page.getByRole("button", { name: "Outside action" }).click()
    expect(outsideClicks).toBe(1)
    expect(warnSpy).not.toHaveBeenCalled()
    await nonModalView.unmount()

    // 2. Modal popover WITH AdaptivePopoverClose (custom data-slot) -> registers headlessly, traps Tab focus, zero warning
    const modalWithCloseView = await render(
      <div>
        <Button>Outside focusable</Button>
        <AdaptivePopover responsive="md" modal={{ popover: true }}>
          <AdaptivePopoverTrigger render={<Button variant="outline" />}>
            Modal trigger
          </AdaptivePopoverTrigger>
          <AdaptivePopoverContent>
            <AdaptivePopoverTitle>Modal popover</AdaptivePopoverTitle>
            <Button>First action</Button>
            <AdaptivePopoverClose
              data-slot="custom"
              render={<Button variant="outline" />}
            >
              Close modal
            </AdaptivePopoverClose>
          </AdaptivePopoverContent>
        </AdaptivePopover>
      </div>,
    )

    await page.getByRole("button", { name: "Modal trigger" }).click()
    const modalDialog = page.getByRole("dialog", { name: "Modal popover" })
    await expect.element(modalDialog).toBeVisible()
    await expect
      .element(page.getByRole("button", { name: "Close modal" }))
      .toHaveAttribute("data-slot", "custom")
    await nextFrames(3)
    expect(warnSpy).not.toHaveBeenCalled()

    // Tabbing repeatedly stays trapped inside the popover popup
    const popupEl = modalDialog.element()
    for (let i = 0; i < 4; i += 1) {
      await userEvent.keyboard("{Tab}")
      expect(popupEl.contains(document.activeElement)).toBe(true)
    }

    await page.getByRole("button", { name: "Close modal" }).click()
    await expect.element(modalDialog).not.toBeInTheDocument()
    await modalWithCloseView.unmount()

    // 2b. Modal popover WITH AdaptivePopoverFooter showCloseButton -> registers headlessly, zero warning
    const modalWithFooterCloseView = await render(
      <AdaptivePopover responsive="md" modal={{ popover: true }}>
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          Footer close trigger
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent>
          <AdaptivePopoverTitle>Footer close popover</AdaptivePopoverTitle>
          <AdaptivePopoverFooter showCloseButton />
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )

    await page.getByRole("button", { name: "Footer close trigger" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Footer close popover" }))
      .toBeVisible()
    await nextFrames(3)
    expect(warnSpy).not.toHaveBeenCalled()
    await modalWithFooterCloseView.unmount()

    // 3. Modal popover WITHOUT AdaptivePopoverClose -> emits dev warning
    const modalWithoutCloseView = await render(
      <AdaptivePopover responsive="md" modal={{ popover: "trap-focus" }}>
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          Missing close trigger
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent>
          <AdaptivePopoverTitle>No close button</AdaptivePopoverTitle>
          <Button>Action only</Button>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )

    await page.getByRole("button", { name: "Missing close trigger" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "No close button" }))
      .toBeVisible()
    await nextFrames(3)

    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0]?.[0]).toContain("AdaptivePopoverClose")
    await modalWithoutCloseView.unmount()
  })

  it("applies positioning and hover props strictly on popover, prevents Sheet side collision, and forwards showCloseButton strictly on sheet", async () => {
    await page.viewport(1200, 800)

    const view = await render(
      <div className="flex min-h-80 items-center justify-center">
        <AdaptivePopover
          sheetSurface={sheetSurface}
          responsive={{
            base: "drawer-bottom",
            sm: "sheet-right",
            lg: "popover",
          }}
        >
          <AdaptivePopoverTrigger
            openOnHover
            delay={10}
            closeDelay={10}
            render={<Button variant="outline" />}
          >
            Hover or click
          </AdaptivePopoverTrigger>
          <AdaptivePopoverContent
            side="left"
            align="start"
            sideOffset={8}
            alignOffset={2}
            showCloseButton={false}
          >
            <AdaptivePopoverTitle>Positioned content</AdaptivePopoverTitle>
            <p>Content details</p>
          </AdaptivePopoverContent>
        </AdaptivePopover>
      </div>,
    )

    const trigger = page.getByRole("button", { name: "Hover or click" })

    // On popover: openOnHover opens on hover, side="left" applies
    await userEvent.hover(trigger)
    const popoverDialog = page.getByRole("dialog", {
      name: "Positioned content",
    })
    await expect.element(popoverDialog).toBeVisible()
    await expect
      .element(popoverDialog)
      .toHaveAttribute("data-surface", "popover")
    await expect.element(popoverDialog).toHaveAttribute("data-side", "left")
    await expect.element(popoverDialog).toHaveAttribute("data-align", "start")
    expect(document.querySelector('[data-slot="sheet-close"]')).toBeNull()

    // Resize to Sheet (edge: "right"): side="left" from Content MUST NOT override Sheet's right Edge Direction
    await page.viewport(720, 800)
    const sheetDialog = page.getByRole("dialog", { name: "Positioned content" })
    await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(sheetDialog).toHaveAttribute("data-edge", "right")
    await expect.element(sheetDialog).toHaveAttribute("data-side", "right")
    // showCloseButton={false} hides Sheet's default close button
    expect(document.querySelector('[data-slot="sheet-close"]')).toBeNull()
    // Hover props must not leak onto DOM trigger
    const sheetTriggerEl = document.querySelector('[data-slot="sheet-trigger"]')
    expect(sheetTriggerEl).not.toBeNull()
    expect(sheetTriggerEl?.hasAttribute("openonhover")).toBe(false)
    expect(sheetTriggerEl?.hasAttribute("closedelay")).toBe(false)

    // Resize to Drawer: positioning props stripped cleanly
    await page.viewport(390, 844)
    const drawerDialog = page.getByRole("dialog", {
      name: "Positioned content",
    })
    await expect.element(drawerDialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(drawerDialog).toHaveAttribute("data-edge", "bottom")
    expect(drawerDialog.element().hasAttribute("side")).toBe(false)
    expect(drawerDialog.element().hasAttribute("align")).toBe(false)
    await view.unmount()

    // Default showCloseButton on sheet is true
    await page.viewport(720, 800)
    const defaultSheetCloseView = await render(
      <AdaptivePopover
        sheetSurface={sheetSurface}
        responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
        defaultOpen
      >
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          Sheet default close
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent aria-label="Sheet with default close">
          <p>Sheet content</p>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )

    await expect
      .element(page.getByRole("dialog", { name: "Sheet with default close" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(document.querySelector('[data-slot="sheet-close"]')).not.toBeNull()
    await defaultSheetCloseView.unmount()
  })

  it("enforces 3-tier i18n-safe accessible naming without warning on desktop popover or injecting English text", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. Desktop popover without Title or aria-label -> zero warning, zero injected English
    await page.viewport(1200, 800)
    const desktopView = await render(
      <AdaptivePopover responsive="md" defaultOpen>
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          Desktop unlabeled
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent>
          <p>Compact content</p>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )

    await nextFrames(3)
    const popoverPopup = document.querySelector('[data-slot="popover-content"]')
    expect(popoverPopup).not.toBeNull()
    expect(popoverPopup?.getAttribute("aria-label")).toBeNull()
    expect(warnSpy).not.toHaveBeenCalled()
    await desktopView.unmount()

    // 2. Mobile Drawer with sr-only Title -> zero warning, zero axe violations
    await page.viewport(390, 844)
    const srOnlyView = await render(
      <AdaptivePopover responsive="md" defaultOpen>
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          SR title trigger
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent>
          <AdaptivePopoverTitle className="sr-only">
            Paramètres rapides
          </AdaptivePopoverTitle>
          <p>Contenu</p>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )

    await expect
      .element(page.getByRole("dialog", { name: "Paramètres rapides" }))
      .toBeVisible()
    await nextFrames(3)
    expect(warnSpy).not.toHaveBeenCalled()
    expect((await runAxe(document.body)).violations).toEqual([])
    await srOnlyView.unmount()

    // 3. Mobile Drawer WITHOUT Title / aria-label / aria-labelledby -> warns in dev, injects no English
    const unlabeledDrawerView = await render(
      <AdaptivePopover responsive="md" defaultOpen>
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          Unlabeled drawer
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent>
          <p>Missing name</p>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )

    await nextFrames(3)
    const drawerPopup = document.querySelector('[data-slot="drawer-popup"]')
    expect(drawerPopup).not.toBeNull()
    expect(drawerPopup?.getAttribute("aria-label")).toBeNull()
    expect(drawerPopup?.getAttribute("aria-labelledby")).toBeNull()
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0]?.[0]).toContain("AdaptivePopover")
    await unlabeledDrawerView.unmount()
  })

  it("normalizes Body/Footer and CSS :has() unstructured drop-in scrolling with bottom keyboard clearance and zero double-padding on PopoverContent", async () => {
    // 1. PopoverContent has zero double-padding with Body/Footer
    await page.viewport(1200, 800)
    const popoverView = await render(
      <AdaptivePopover responsive="md" defaultOpen>
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          Padding check
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent aria-label="Padding popover">
          <AdaptivePopoverBody>
            <p>Body item</p>
          </AdaptivePopoverBody>
          <AdaptivePopoverFooter>
            <Button size="sm">Save</Button>
          </AdaptivePopoverFooter>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )

    const popoverContent = document.querySelector(
      '[data-slot="popover-content"]',
    ) as HTMLElement
    const popoverBody = document.querySelector(
      '[data-slot="adaptive-popover-body"]',
    ) as HTMLElement
    const bodyItem = popoverBody.querySelector("p") as HTMLElement
    const contentStyle = getComputedStyle(popoverContent)
    const contentRect = popoverContent.getBoundingClientRect()
    const bodyRect = popoverBody.getBoundingClientRect()
    const itemRect = bodyItem.getBoundingClientRect()
    // Zero double-padding: body child aligns with PopoverContent's inner content edge
    // while scrollport keeps >= 3px clearance around focus rings.
    expect(
      Math.abs(
        itemRect.left -
          (contentRect.left +
            parseFloat(contentStyle.borderLeftWidth) +
            parseFloat(contentStyle.paddingLeft)),
      ),
    ).toBeLessThanOrEqual(1)
    expect(itemRect.left - bodyRect.left).toBeGreaterThanOrEqual(3)
    expect(itemRect.top - bodyRect.top).toBeGreaterThanOrEqual(3)
    await popoverView.unmount()

    // 2. Bottom Drawer structured Body + virtual keyboard clearance
    await page.viewport(390, 844)
    const structuredDrawerView = await render(
      <AdaptivePopover responsive="md" defaultOpen>
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          Structured drawer
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent>
          <AdaptivePopoverHeader>
            <AdaptivePopoverTitle>Long form</AdaptivePopoverTitle>
          </AdaptivePopoverHeader>
          <AdaptivePopoverBody>
            <div style={{ height: "900px" }}>Scrollable body</div>
          </AdaptivePopoverBody>
          <AdaptivePopoverFooter>
            <AdaptivePopoverClose render={<Button variant="outline" />}>
              Close
            </AdaptivePopoverClose>
          </AdaptivePopoverFooter>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )

    const drawerInnerStructured = document.querySelector(
      '[data-slot="adaptive-popover-inner"]',
    ) as HTMLElement
    const drawerBody = document.querySelector(
      '[data-slot="adaptive-popover-body"]',
    ) as HTMLElement
    expect(getComputedStyle(drawerBody).overflowY).toBe("auto")
    expect(getComputedStyle(drawerInnerStructured).overflowY).not.toBe("auto")

    drawerInnerStructured.style.setProperty("--drawer-keyboard-inset", "200px")
    await nextFrames(2)
    expect(
      parseFloat(getComputedStyle(drawerInnerStructured).paddingBottom),
    ).toBeGreaterThanOrEqual(200)
    await structuredDrawerView.unmount()

    // 3. Bottom Drawer unstructured drop-in (:has() fallback) -> inner shell scrolls, gets p-4 + keyboard clearance
    const unstructuredDrawerView = await render(
      <AdaptivePopover responsive="md" defaultOpen>
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          Unstructured drawer
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent aria-label="Drop-in calendar">
          <div style={{ height: "900px" }}>Unstructured tall child</div>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )

    const drawerInnerUnstructured = document.querySelector(
      '[data-slot="adaptive-popover-inner"]',
    ) as HTMLElement
    expect(getComputedStyle(drawerInnerUnstructured).overflowY).toBe("auto")
    expect(
      parseFloat(getComputedStyle(drawerInnerUnstructured).paddingLeft),
    ).toBeGreaterThan(0)
    const baseUnstructuredPaddingBottom = parseFloat(
      getComputedStyle(drawerInnerUnstructured).paddingBottom,
    )
    drawerInnerUnstructured.style.setProperty(
      "--drawer-keyboard-inset",
      "180px",
    )
    await nextFrames(2)
    expect(
      parseFloat(getComputedStyle(drawerInnerUnstructured).paddingBottom),
    ).toBeCloseTo(baseUnstructuredPaddingBottom + 180, 1)
    await unstructuredDrawerView.unmount()
  })

  it("supports detached handle.open(triggerId) across all 3 Surfaces and guards unanchored popover calls safely across live resizes", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. Multi-trigger detached handle across Popover -> Sheet -> Drawer -> Popover
    await page.viewport(1200, 800)
    const multiHandle = createAdaptiveOverlayHandle<{
      readonly label: string
    }>()

    const multiView = await render(
      <div className="flex gap-4 p-8">
        <AdaptivePopoverTrigger
          handle={multiHandle}
          id="row-alpha"
          payload={{ label: "Alpha row" }}
          render={<Button variant="outline" />}
        >
          Row Alpha
        </AdaptivePopoverTrigger>
        <AdaptivePopoverTrigger
          handle={multiHandle}
          id="row-beta"
          payload={{ label: "Beta row" }}
          render={<Button variant="outline" />}
        >
          Row Beta
        </AdaptivePopoverTrigger>
        <Button onClick={() => multiHandle.open("row-beta")}>
          Open Beta Imperatively
        </Button>
        <Button
          onClick={() =>
            multiHandle.openWithPayload({ label: "Unanchored payload" })
          }
        >
          Open Unanchored
        </Button>
        <AdaptivePopover
          sheetSurface={sheetSurface}
          handle={multiHandle}
          responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
        >
          {({ payload }) => (
            <AdaptivePopoverContent aria-label="Row details">
              <p data-testid="row-payload">{payload?.label ?? "Empty"}</p>
              <AdaptivePopoverClose render={<Button variant="outline" />}>
                Close row
              </AdaptivePopoverClose>
            </AdaptivePopoverContent>
          )}
        </AdaptivePopover>
      </div>,
    )

    // Imperative open("row-beta") works on Popover
    await page.getByRole("button", { name: "Open Beta Imperatively" }).click()
    const rowDialog = page.getByRole("dialog", { name: "Row details" })
    await expect.element(rowDialog).toHaveAttribute("data-surface", "popover")
    await expect
      .element(page.getByTestId("row-payload"))
      .toHaveTextContent("Beta row")

    // Resize to Sheet and Drawer while open -> stays open with payload preserved
    await page.viewport(720, 800)
    await expect.element(rowDialog).toHaveAttribute("data-surface", "sheet")
    await expect
      .element(page.getByTestId("row-payload"))
      .toHaveTextContent("Beta row")

    await page.viewport(390, 844)
    await expect.element(rowDialog).toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByTestId("row-payload"))
      .toHaveTextContent("Beta row")

    // Resize back to Popover and close via Escape -> focus returns to row-beta
    await page.viewport(1200, 800)
    await expect.element(rowDialog).toHaveAttribute("data-surface", "popover")
    await userEvent.keyboard("{Escape}")
    await expect.element(rowDialog).not.toBeInTheDocument()
    await expect
      .element(page.getByRole("button", { name: "Row Beta" }))
      .toHaveFocus()

    // Unanchored openWithPayload on Drawer succeeds, then resizing to Popover with 2 triggers closes gracefully with dev warning (zero unhandled throw)
    await page.viewport(390, 844)
    await page.getByRole("button", { name: "Open Unanchored" }).click()
    await expect.element(rowDialog).toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByTestId("row-payload"))
      .toHaveTextContent("Unanchored payload")

    await page.viewport(1200, 800)
    await nextFrames(3)
    await expect.element(rowDialog).not.toBeInTheDocument()
    expect(multiHandle.isOpen).toBe(false)
    expect(warnSpy).toHaveBeenCalled()

    // Calling handle.open("missing-trigger") directly on Popover closes gracefully without throwing
    warnSpy.mockClear()
    expect(() => multiHandle.open("missing-trigger")).not.toThrow()
    await nextFrames(2)
    expect(multiHandle.isOpen).toBe(false)
    expect(warnSpy).toHaveBeenCalled()
    await multiView.unmount()

    // 2. Unanchored openWithPayload WITH a lone mounted inline trigger falls back safely across Drawer -> Popover with zero warnings
    warnSpy.mockClear()
    await page.viewport(390, 844)
    const loneHandle = createAdaptiveOverlayHandle<{
      readonly summary: string
    }>()

    const loneView = await render(
      <div className="p-8">
        <Button
          onClick={() =>
            loneHandle.openWithPayload({ summary: "Lone fallback" })
          }
        >
          Open Lone Payload
        </Button>
        <AdaptivePopover handle={loneHandle} responsive="md">
          {({ payload }) => (
            <>
              <AdaptivePopoverTrigger render={<Button variant="outline" />}>
                Lone inline trigger
              </AdaptivePopoverTrigger>
              <AdaptivePopoverContent aria-label="Lone popover">
                <p data-testid="lone-payload">{payload?.summary ?? "None"}</p>
              </AdaptivePopoverContent>
            </>
          )}
        </AdaptivePopover>
      </div>,
    )

    await page.getByRole("button", { name: "Open Lone Payload" }).click()
    const loneDialog = page.getByRole("dialog", { name: "Lone popover" })
    await expect.element(loneDialog).toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByTestId("lone-payload"))
      .toHaveTextContent("Lone fallback")

    // Resize to desktop Popover -> anchors cleanly to the lone inline trigger without closing or warning
    await page.viewport(1200, 800)
    await expect.element(loneDialog).toHaveAttribute("data-surface", "popover")
    await expect
      .element(page.getByTestId("lone-payload"))
      .toHaveTextContent("Lone fallback")
    expect(warnSpy).not.toHaveBeenCalled()
    await loneView.unmount()
  })

  it("renders runnable AdaptivePopoverDemo cleanly across desktop, tablet, and mobile with zero axe violations and zero warnings", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    await page.viewport(1440, 900)
    await render(
      <div className="p-8">
        <AdaptivePopoverDemo />
      </div>,
    )

    const trigger = page.getByRole("button", { name: "Dimensions" })
    await trigger.click()
    const dialog = page.getByRole("dialog", { name: "Dimensions" })
    await expect.element(dialog).toHaveAttribute("data-surface", "popover")
    expect((await runAxe(document.body)).violations).toEqual([])

    // Edit input and resize to tablet Sheet and phone Drawer
    const widthInput = page.getByLabelText("Width")
    const heightInput = page.getByLabelText("Height")
    expect(widthInput.element().getAttribute("name")).toBe("width")
    expect(widthInput.element().getAttribute("autocomplete")).toBe("off")
    expect(widthInput.element().getAttribute("spellcheck")).toBe("false")
    expect(heightInput.element().getAttribute("name")).toBe("height")
    expect(heightInput.element().getAttribute("autocomplete")).toBe("off")
    expect(heightInput.element().getAttribute("spellcheck")).toBe("false")
    await userEvent.fill(widthInput, "320px")
    await expect.element(widthInput).toHaveValue("320px")

    await page.viewport(768, 800)
    await expect.element(dialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(page.getByLabelText("Width")).toHaveValue("320px")
    expect((await runAxe(document.body)).violations).toEqual([])

    await page.viewport(390, 844)
    await expect.element(dialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(page.getByLabelText("Width")).toHaveValue("320px")
    expect((await runAxe(document.body)).violations).toEqual([])

    await page.getByRole("button", { name: "Done" }).click()
    await expect.element(dialog).not.toBeInTheDocument()
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("cleans up detached trigger registrations after re-renders and unmount (F1 regression)", async () => {
    await page.viewport(1200, 800)
    const handle = createAdaptiveOverlayHandle<{ readonly label: string }>()
    const stablePayload = { label: "stable-item" }

    function DetachedLifecycleHarness() {
      const [mounted, setMounted] = useState(true)
      const [count, setCount] = useState(0)

      return (
        <div>
          <Button type="button" onClick={() => setCount((n) => n + 1)}>
            Rerender ({count})
          </Button>
          <Button type="button" onClick={() => setMounted(false)}>
            Unmount trigger
          </Button>
          {mounted ? (
            <AdaptivePopoverTrigger
              id="detached-popover-trigger"
              handle={handle}
              payload={stablePayload}
              render={<Button variant="outline" />}
            >
              Detached trigger ({count})
            </AdaptivePopoverTrigger>
          ) : null}
          <AdaptivePopover handle={handle}>
            {({ payload }) => (
              <AdaptivePopoverContent aria-label="Detached popover">
                <p>{payload?.label ?? "empty"}</p>
              </AdaptivePopoverContent>
            )}
          </AdaptivePopover>
        </div>
      )
    }

    const view = await render(<DetachedLifecycleHarness />)
    expect(handle.getTriggerIds()).toEqual(["detached-popover-trigger"])

    // Re-render multiple times to trigger ref re-attachment
    await page.getByRole("button", { name: "Rerender (0)" }).click()
    await page.getByRole("button", { name: "Rerender (1)" }).click()
    expect(handle.getTriggerIds()).toEqual(["detached-popover-trigger"])

    // Unmount detached trigger -> handle must not retain stale IDs or leaked DOM nodes
    await page.getByRole("button", { name: "Unmount trigger" }).click()
    await expect.poll(() => handle.getTriggerIds()).toEqual([])
    expect(handle.getTrigger("detached-popover-trigger")).toBeUndefined()

    await view.unmount()
  })

  it("routes overlay actions.close() through onOpenChange + details.cancel() and notifies controlled unanchored guard (F10 regression)", async () => {
    await page.viewport(1200, 800)
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. Uncontrolled without handle: actionsRef.current.close() fires onOpenChange and respects details.cancel()
    let shouldCancel = true
    const uncontrolledReasons: string[] = []
    const actionsRef: { current: AdaptivePopoverActions | null } = {
      current: null,
    }

    const uncontrolledView = await render(
      <AdaptivePopover
        defaultOpen
        actionsRef={actionsRef}
        onOpenChange={(nextOpen, details) => {
          if (!nextOpen) {
            uncontrolledReasons.push(details.reason)
            if (shouldCancel) {
              details.cancel()
            }
          }
        }}
      >
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          Open uncontrolled
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent aria-label="Uncontrolled popover">
          <Button type="button" onClick={() => actionsRef.current?.close()}>
            Imperative overlay close
          </Button>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )

    const uncontrolledDialog = page.getByRole("dialog", {
      name: "Uncontrolled popover",
    })
    await expect.element(uncontrolledDialog).toBeVisible()

    // Canceled close -> stays open and onOpenChange was invoked
    await page.getByRole("button", { name: "Imperative overlay close" }).click()
    expect(uncontrolledReasons).toEqual(["imperative-action"])
    await expect.element(uncontrolledDialog).toBeVisible()

    // Allowed close -> closes cleanly
    shouldCancel = false
    await page.getByRole("button", { name: "Imperative overlay close" }).click()
    expect(uncontrolledReasons).toEqual([
      "imperative-action",
      "imperative-action",
    ])
    await expect.element(uncontrolledDialog).not.toBeInTheDocument()
    await uncontrolledView.unmount()

    // 2. Controlled + handle unanchored guard notifies onOpenChange(false, details)
    const handle = createAdaptiveOverlayHandle<string>()
    const controlledCalls: Array<{
      readonly open: boolean
      readonly reason: string
    }> = []

    function ControlledUnanchoredProbe() {
      const [open, setOpen] = useState(true)
      return (
        <div>
          <output data-testid="controlled-open">{String(open)}</output>
          <AdaptivePopover
            handle={handle}
            open={open}
            onOpenChange={(nextOpen, details) => {
              controlledCalls.push({ open: nextOpen, reason: details.reason })
              setOpen(nextOpen)
            }}
          >
            <AdaptivePopoverContent aria-label="Controlled unanchored">
              <p>Body</p>
            </AdaptivePopoverContent>
          </AdaptivePopover>
        </div>
      )
    }

    const controlledView = await render(<ControlledUnanchoredProbe />)
    await expect
      .element(page.getByTestId("controlled-open"))
      .toHaveTextContent("false")
    expect(controlledCalls).toEqual([
      { open: false, reason: "imperative-action" },
    ])
    expect(handle.isOpen).toBe(false)
    expect(warnSpy).toHaveBeenCalled()

    await controlledView.unmount()
  })

  it("forwards innerClassName strictly to Drawer and Sheet inner shells without leaking onto host PopoverContent", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    await page.viewport(1200, 800)

    const view = await render(
      <AdaptivePopover
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{
          base: "drawer-bottom",
          sm: "sheet-bottom",
          lg: "popover",
        }}
      >
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          Open inner class test
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent
          aria-label="Inner class popover"
          innerClassName="px-6 data-[edge=bottom]:pb-0"
        >
          <AdaptivePopoverBody>
            <p>Body content</p>
          </AdaptivePopoverBody>
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )

    // 1. Native "popover" Surface: innerClassName never leaks onto host PopoverContent
    const dialog = page.getByRole("dialog", { name: "Inner class popover" })
    await expect.element(dialog).toHaveAttribute("data-surface", "popover")
    const popoverEl = dialog.element() as HTMLElement
    expect(popoverEl.hasAttribute("innerclassname")).toBe(false)
    expect(popoverEl.classList.contains("px-6")).toBe(false)
    expect(errorSpy).not.toHaveBeenCalled()

    // 2. Sheet Surface: innerClassName merges onto inner shell
    await page.viewport(720, 800)
    await expect.element(dialog).toHaveAttribute("data-surface", "sheet")
    const sheetInner = document.querySelector(
      '[data-slot="adaptive-popover-inner"]',
    ) as HTMLElement
    expect(sheetInner).not.toBeNull()
    expect(sheetInner.classList.contains("px-6")).toBe(true)
    expect(getComputedStyle(sheetInner).paddingBottom).toBe("0px")

    // 3. Drawer Surface: innerClassName merges onto inner shell and can override bottom keyboard clearance
    await page.viewport(390, 844)
    await expect.element(dialog).toHaveAttribute("data-surface", "drawer")
    const drawerInner = document.querySelector(
      '[data-slot="adaptive-popover-inner"]',
    ) as HTMLElement
    expect(drawerInner).not.toBeNull()
    expect(drawerInner.classList.contains("px-6")).toBe(true)
    drawerInner.style.setProperty("--drawer-keyboard-inset", "160px")
    await nextFrames(2)
    expect(getComputedStyle(drawerInner).paddingBottom).toBe("0px")

    expect(errorSpy).not.toHaveBeenCalled()
    await view.unmount()
  })

  it("constrains popover to --available-height with non-shrinking Footer, warns on unlabeled modal popover, and provides coarse 44px Footer showCloseButton parity", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    await page.viewport(1200, 420)

    function HardenedPopoverHarness() {
      const inputRef = useRef<HTMLInputElement | null>(null)
      const finalFocusRef = useRef<HTMLButtonElement | null>(null)
      return (
        <div className="p-4">
          <Button ref={finalFocusRef} type="button">
            After close
          </Button>
          <AdaptivePopover
            sheetSurface={sheetSurface}
            responsive={{ base: "drawer", sm: "sheet", lg: "popover" }}
            modal={{ popover: true, drawer: true, sheet: true }}
          >
            <AdaptivePopoverTrigger render={<Button variant="outline" />}>
              Open tall modal popover
            </AdaptivePopoverTrigger>
            <AdaptivePopoverContent
              initialFocus={inputRef}
              finalFocus={finalFocusRef}
            >
              <AdaptivePopoverHeader>
                <AdaptivePopoverTitle>Tall Popover</AdaptivePopoverTitle>
              </AdaptivePopoverHeader>
              <AdaptivePopoverBody data-testid="tall-popover-body">
                <input
                  ref={inputRef}
                  aria-label="Popover focus input"
                  defaultValue="ready"
                />
                <div style={{ height: "900px" }}>Very tall popover body</div>
              </AdaptivePopoverBody>
              <AdaptivePopoverFooter showCloseButton />
            </AdaptivePopoverContent>
          </AdaptivePopover>
        </div>
      )
    }

    const tallView = await render(<HardenedPopoverHarness />)
    await page.getByRole("button", { name: "Open tall modal popover" }).click()
    const popoverDialog = page.getByRole("dialog", { name: "Tall Popover" })
    await expect
      .element(popoverDialog)
      .toHaveAttribute("data-surface", "popover")
    await waitForSettledOpacity('[data-slot="popover-content"]')
    await nextFrames(2)

    // 1. initialFocus lands on inputRef; modal popover with Title + Footer showCloseButton emits zero warnings
    await expect
      .element(page.getByLabelText("Popover focus input"))
      .toHaveFocus()
    expect(warnSpy).not.toHaveBeenCalled()

    // 2. PopoverContent constrains height to --available-height, Body scrolls, Footer does not shrink
    const popoverEl = document.querySelector<HTMLElement>(
      '[data-slot="popover-content"]',
    )!
    const bodyEl = document.querySelector<HTMLElement>(
      '[data-testid="tall-popover-body"]',
    )!
    const footerEl = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-popover-footer"]',
    )!
    const footerCloseBtn = footerEl.querySelector<HTMLElement>(
      '[data-slot="popover-close"]',
    )!
    expect(popoverEl.getBoundingClientRect().height).toBeLessThanOrEqual(420)
    expect(bodyEl.scrollHeight).toBeGreaterThan(bodyEl.clientHeight)
    bodyEl.scrollTop = 120
    expect(bodyEl.scrollTop).toBeGreaterThan(0)
    expect(getComputedStyle(footerEl).flexShrink).toBe("0")
    expect(footerCloseBtn).not.toBeNull()

    // 3. Coarse pointer expands Footer showCloseButton to >= 44x44px across Popover, Sheet, and Drawer
    if (supportsCdp()) {
      await emulateCoarseTouch(1200, 420)
      const popoverCloseRect = footerCloseBtn.getBoundingClientRect()
      expect(popoverCloseRect.height).toBeGreaterThanOrEqual(44)
      expect(popoverCloseRect.width).toBeGreaterThanOrEqual(44)

      await emulateCoarseTouch(720, 600)
      await expect
        .element(popoverDialog)
        .toHaveAttribute("data-surface", "sheet")
      const sheetFooterClose = document.querySelector<HTMLElement>(
        '[data-slot="sheet-footer"] [data-slot="sheet-close"]',
      )!
      expect(
        sheetFooterClose.getBoundingClientRect().height,
      ).toBeGreaterThanOrEqual(44)

      await emulateCoarseTouch(390, 700)
      await expect
        .element(popoverDialog)
        .toHaveAttribute("data-surface", "drawer")
      const drawerFooterClose = document.querySelector<HTMLElement>(
        '[data-slot="drawer-footer"] [data-slot="drawer-close"]',
      )!
      expect(
        drawerFooterClose.getBoundingClientRect().height,
      ).toBeGreaterThanOrEqual(44)
      await resetEmulation()
      await page.viewport(1200, 420)
      await expect
        .element(popoverDialog)
        .toHaveAttribute("data-surface", "popover")
    }

    expect((await runAxe(document.body)).violations).toEqual([])

    // 4. Footer close button dismisses and restores focus to finalFocusRef
    await page.getByRole("button", { name: "Close" }).click()
    await expect.element(popoverDialog).not.toBeInTheDocument()
    await expect
      .element(page.getByRole("button", { name: "After close" }))
      .toHaveFocus()
    await tallView.unmount()

    // 5. Modal popover WITHOUT Title / aria-label / aria-labelledby emits dev accessible-name warning
    await page.viewport(1200, 800)
    const unlabeledModalView = await render(
      <AdaptivePopover responsive="md" defaultOpen modal={{ popover: true }}>
        <AdaptivePopoverTrigger render={<Button variant="outline" />}>
          Unlabeled modal trigger
        </AdaptivePopoverTrigger>
        <AdaptivePopoverContent>
          <p>Missing accessible name</p>
          <AdaptivePopoverFooter showCloseButton />
        </AdaptivePopoverContent>
      </AdaptivePopover>,
    )
    await nextFrames(3)
    const nameWarnings = warnSpy.mock.calls.filter(([msg]) =>
      String(msg).includes("accessible name"),
    )
    expect(nameWarnings).toHaveLength(1)
    await unlabeledModalView.unmount()

    // 6. Split overlay contexts isolate AdaptivePopoverContent from detached handle payload updates
    const handle = createAdaptiveOverlayHandle<{ readonly label: string }>()
    let contentRenders = 0
    const StaticPopoverContent = memo(function StaticPopoverContent() {
      return (
        <Profiler
          id="popover-content-split-context"
          onRender={() => {
            contentRenders += 1
          }}
        >
          <AdaptivePopoverContent>
            <AdaptivePopoverHeader>
              <AdaptivePopoverTitle>Split context popover</AdaptivePopoverTitle>
            </AdaptivePopoverHeader>
            <p>Static popover content</p>
          </AdaptivePopoverContent>
        </Profiler>
      )
    })

    const splitView = await render(
      <div>
        <AdaptivePopoverTrigger
          handle={handle}
          id="pop-split-a"
          payload={{ label: "A" }}
          render={<Button variant="outline" />}
        >
          Popover A
        </AdaptivePopoverTrigger>
        <AdaptivePopoverTrigger
          handle={handle}
          id="pop-split-b"
          payload={{ label: "B" }}
          render={<Button variant="outline" />}
        >
          Popover B
        </AdaptivePopoverTrigger>
        <AdaptivePopover
          sheetSurface={sheetSurface}
          handle={handle}
          responsive={{ base: "sheet" }}
        >
          <StaticPopoverContent />
        </AdaptivePopover>
      </div>,
    )
    await page.getByRole("button", { name: "Popover A" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Split context popover" }))
      .toBeVisible()
    await nextFrames(2)
    const rendersAfterOpen = contentRenders
    handle.openWithPayload({ label: "B" })
    await nextFrames(2)
    expect(contentRenders).toBe(rendersAfterOpen)
    await splitView.unmount()
  })
})
