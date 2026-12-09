import { createElement, memo, Profiler, useRef, useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { sheetSurface } from "@/components/ui/sheet-surface"
import { Button } from "@/components/ui/button"
import {
  SysthemeDialog,
  SysthemeDialogBody,
  SysthemeDialogClose,
  SysthemeDialogContent,
  SysthemeDialogDescription,
  SysthemeDialogFooter,
  SysthemeDialogHeader,
  SysthemeDialogTitle,
  SysthemeDialogTrigger,
  type SysthemeDialogChangeEventDetails,
} from "@/components/ui/systheme-dialog"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"
import { SysthemeDialogDemo } from "../../../registry/shadcn/examples/overlays/systheme-dialog-demo"
import { runAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  emulateReducedMotion,
  expectFocusRingUnclipped,
  nextFrames,
  parsePx,
  resetEmulation,
  supportsCdp,
  waitForSettledOpacity,
} from "../../setup/browser-helpers"

afterEach(async () => {
  document.documentElement.dir = "ltr"
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("SysthemeDialog", () => {
  it("hydrates SSR renderToString markup on the client with zero console errors or warnings", async () => {
    await page.viewport(1024, 768)
    const errorSpy = vi.spyOn(console, "error")
    const warnSpy = vi.spyOn(console, "warn")

    const tree = createElement(
      SysthemeDialog,
      null,
      createElement(SysthemeDialogTrigger, null, "Hydrated trigger"),
      createElement(
        SysthemeDialogContent,
        null,
        createElement(
          SysthemeDialogHeader,
          null,
          createElement(SysthemeDialogTitle, null, "Hydrated dialog"),
          createElement(SysthemeDialogDescription, null, "Hydration check."),
        ),
        createElement(SysthemeDialogBody, null, "Content"),
      ),
    )

    const ssrHtml = renderToString(tree)
    expect(ssrHtml).toContain('data-slot="dialog-trigger"')
    expect(ssrHtml).toContain('data-surface="dialog"')

    const container = document.createElement("div")
    container.innerHTML = ssrHtml
    document.body.appendChild(container)

    const root = hydrateRoot(container, tree)
    try {
      await nextFrames(4)
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()

      await page.getByRole("button", { name: "Hydrated trigger" }).click()
      await expect
        .element(page.getByRole("dialog", { name: "Hydrated dialog" }))
        .toHaveAttribute("data-surface", "dialog")
    } finally {
      root.unmount()
      container.remove()
    }
  })

  it("renders all 3 Surfaces with preserved host data-slot, zero extra wrapper inside DialogContent, live Breakpoint resize while closed and open, focus restoration, and zero axe violations", async () => {
    await page.viewport(1200, 800)

    await render(
      <SysthemeDialog
        sheetSurface={sheetSurface}
        responsive={{
          base: "drawer-bottom",
          sm: "sheet-right",
          lg: "dialog",
        }}
      >
        <SysthemeDialogTrigger render={<Button variant="outline" />}>
          Edit account
        </SysthemeDialogTrigger>
        <SysthemeDialogContent>
          <SysthemeDialogHeader>
            <SysthemeDialogTitle>Account details</SysthemeDialogTitle>
            <SysthemeDialogDescription>
              Manage your account preferences.
            </SysthemeDialogDescription>
          </SysthemeDialogHeader>
          <SysthemeDialogBody data-testid="dialog-body">
            <p>Profile form fields</p>
          </SysthemeDialogBody>
          <SysthemeDialogFooter>
            <SysthemeDialogClose render={<Button variant="outline" />}>
              Cancel
            </SysthemeDialogClose>
          </SysthemeDialogFooter>
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )

    const trigger = page.getByRole("button", { name: "Edit account" })

    // Live Breakpoint resize while closed updates trigger attributes cleanly
    await expect.element(trigger).toHaveAttribute("data-slot", "dialog-trigger")
    await expect.element(trigger).toHaveAttribute("data-surface", "dialog")
    await expect.element(trigger).not.toHaveAttribute("data-edge")

    await page.viewport(720, 800)
    await expect.element(trigger).toHaveAttribute("data-slot", "sheet-trigger")
    await expect.element(trigger).toHaveAttribute("data-surface", "sheet")
    await expect.element(trigger).toHaveAttribute("data-edge", "right")

    await page.viewport(390, 844)
    await expect.element(trigger).toHaveAttribute("data-slot", "drawer-trigger")
    await expect.element(trigger).toHaveAttribute("data-surface", "drawer")
    await expect.element(trigger).toHaveAttribute("data-edge", "bottom")

    // Return to desktop (>= lg) and open on "dialog"
    await page.viewport(1200, 800)
    await expect.element(trigger).toHaveAttribute("data-surface", "dialog")
    await trigger.click()

    const dialog = page.getByRole("dialog", { name: "Account details" })
    await expect.element(dialog).toBeVisible()
    await expect.element(dialog).toHaveAttribute("data-slot", "dialog-content")
    await expect.element(dialog).toHaveAttribute("data-surface", "dialog")
    await expect.element(dialog).not.toHaveAttribute("data-edge")

    // Zero extra wrapper div inside DialogContent on "dialog"
    const dialogContentEl = document.querySelector(
      '[data-slot="dialog-content"]',
    ) as HTMLElement
    expect(
      dialogContentEl.querySelector('[data-slot="systheme-dialog-inner"]'),
    ).toBeNull()
    const directChildSlots = Array.from(dialogContentEl.children).map((el) =>
      el.getAttribute("data-slot"),
    )
    expect(directChildSlots).toEqual([
      "dialog-header",
      "systheme-dialog-body",
      "dialog-footer",
      "dialog-close",
    ])
    expect(
      document.querySelectorAll(
        '[data-slot="dialog-content"], [data-slot="drawer-popup"], [data-slot="sheet-content"]',
      ).length,
    ).toBe(1)

    const dialogAxe = await runAxe(document.body)
    expect(dialogAxe.violations).toEqual([])

    // Resize while open -> Sheet (sm..lg)
    await page.viewport(720, 800)
    await expect.element(dialog).toHaveAttribute("data-slot", "sheet-content")
    await expect.element(dialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(dialog).toHaveAttribute("data-edge", "right")
    await expect.element(dialog).toHaveAttribute("data-side", "right")
    expect(
      document.querySelectorAll(
        '[data-slot="dialog-content"], [data-slot="drawer-popup"], [data-slot="sheet-content"]',
      ).length,
    ).toBe(1)

    const sheetAxe = await runAxe(document.body)
    expect(sheetAxe.violations).toEqual([])

    // Resize while open -> Drawer (< sm)
    await page.viewport(390, 844)
    await expect.element(dialog).toHaveAttribute("data-slot", "drawer-popup")
    await expect.element(dialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(dialog).toHaveAttribute("data-edge", "bottom")
    expect(
      document.querySelectorAll(
        '[data-slot="dialog-content"], [data-slot="drawer-popup"], [data-slot="sheet-content"]',
      ).length,
    ).toBe(1)

    const drawerAxe = await runAxe(document.body)
    expect(drawerAxe.violations).toEqual([])

    // Dismiss via Escape after live Surface swap -> keyboard focus returns to trigger
    await userEvent.keyboard("{Escape}")
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(trigger).toHaveFocus()
  })

  it("supports structured SysthemeDialogBody scrolling, CSS :has() unstructured drop-in scrolling, and bottom Drawer keyboard inset clearance", async () => {
    await page.viewport(390, 844)

    // 1. Structured SysthemeDialogBody on bottom Drawer & Sheet
    const structuredView = await render(
      <SysthemeDialog
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{
          base: "drawer-bottom",
          sm: "drawer-right",
          md: "sheet-right",
        }}
      >
        <SysthemeDialogTrigger>Open structured</SysthemeDialogTrigger>
        <SysthemeDialogContent>
          <SysthemeDialogHeader>
            <SysthemeDialogTitle>Structured scroll</SysthemeDialogTitle>
          </SysthemeDialogHeader>
          <SysthemeDialogBody data-testid="structured-body">
            <div style={{ height: "1200px" }}>Long structured content</div>
          </SysthemeDialogBody>
          <SysthemeDialogFooter showCloseButton />
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )

    const dialog = page.getByRole("dialog", { name: "Structured scroll" })
    await expect.element(dialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(dialog).toHaveAttribute("data-edge", "bottom")

    const structuredBody = document.querySelector(
      '[data-testid="structured-body"]',
    ) as HTMLElement
    const drawerInner = document.querySelector(
      '[data-slot="systheme-dialog-inner"]',
    ) as HTMLElement
    const drawerViewport = document.querySelector(
      '[data-slot="drawer-viewport"]',
    ) as HTMLElement

    expect(getComputedStyle(structuredBody).overflowY).toBe("auto")
    expect(getComputedStyle(structuredBody).overscrollBehaviorY).toBe("contain")
    expect(getComputedStyle(drawerInner).overflowY).toBe("visible")

    // Bottom Drawer applies --drawer-keyboard-inset clearance
    drawerViewport.style.setProperty("--drawer-keyboard-inset", "110px")
    expect(getComputedStyle(drawerInner).paddingBottom).toBe("110px")

    // Right Drawer gates bottom clearance off
    await page.viewport(680, 844)
    await expect.element(dialog).toHaveAttribute("data-edge", "right")
    expect(getComputedStyle(drawerInner).paddingBottom).toBe("0px")

    // Sheet structured body scrolls cleanly
    await page.viewport(900, 844)
    await expect.element(dialog).toHaveAttribute("data-surface", "sheet")
    const sheetBody = document.querySelector(
      '[data-testid="structured-body"]',
    ) as HTMLElement
    expect(getComputedStyle(sheetBody).overflowY).toBe("auto")
    expect(getComputedStyle(sheetBody).overscrollBehaviorY).toBe("contain")

    await structuredView.unmount()

    // 2. Unstructured drop-in content (no SysthemeDialogBody) on bottom Drawer & Sheet
    await page.viewport(390, 844)
    await render(
      <SysthemeDialog
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{
          base: "drawer-bottom",
          md: "sheet-right",
        }}
      >
        <SysthemeDialogTrigger>Open unstructured</SysthemeDialogTrigger>
        <SysthemeDialogContent>
          <SysthemeDialogHeader>
            <SysthemeDialogTitle>Unstructured scroll</SysthemeDialogTitle>
          </SysthemeDialogHeader>
          <div style={{ height: "1200px" }}>Drop-in content without Body</div>
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )

    const unstructuredDialog = page.getByRole("dialog", {
      name: "Unstructured scroll",
    })
    await expect
      .element(unstructuredDialog)
      .toHaveAttribute("data-surface", "drawer")
    const unstructuredDrawerInner = document.querySelector(
      '[data-slot="systheme-dialog-inner"]',
    ) as HTMLElement
    const unstructuredViewport = document.querySelector(
      '[data-slot="drawer-viewport"]',
    ) as HTMLElement

    expect(getComputedStyle(unstructuredDrawerInner).overflowY).toBe("auto")
    expect(getComputedStyle(unstructuredDrawerInner).overscrollBehaviorY).toBe(
      "contain",
    )
    const baseDrawerPadding = Number.parseFloat(
      getComputedStyle(unstructuredDrawerInner).paddingBottom,
    )
    unstructuredViewport.style.setProperty("--drawer-keyboard-inset", "100px")
    expect(
      Number.parseFloat(
        getComputedStyle(unstructuredDrawerInner).paddingBottom,
      ),
    ).toBeCloseTo(baseDrawerPadding + 100, 1)

    await page.viewport(900, 844)
    await expect
      .element(unstructuredDialog)
      .toHaveAttribute("data-surface", "sheet")
    const unstructuredSheetInner = document.querySelector(
      '[data-slot="systheme-dialog-inner"]',
    ) as HTMLElement
    expect(getComputedStyle(unstructuredSheetInner).overflowY).toBe("auto")
    expect(getComputedStyle(unstructuredSheetInner).overscrollBehaviorY).toBe(
      "contain",
    )
  })

  it("applies Content showCloseButton (default, boolean, per-Surface map, omitted on Drawer) and Footer showCloseButton across all 3 Surfaces", async () => {
    await page.viewport(1200, 800)

    // 1. Default Content showCloseButton (true on dialog/sheet, omitted on drawer) & Footer showCloseButton (default false)
    const defaultsView = await render(
      <SysthemeDialog
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
      >
        <SysthemeDialogContent>
          <SysthemeDialogHeader>
            <SysthemeDialogTitle>Close defaults</SysthemeDialogTitle>
          </SysthemeDialogHeader>
          <SysthemeDialogFooter>
            <Button type="button">Save</Button>
          </SysthemeDialogFooter>
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )

    await expect
      .element(page.getByRole("dialog", { name: "Close defaults" }))
      .toHaveAttribute("data-surface", "dialog")
    expect(document.querySelector('[data-slot="dialog-close"]')).not.toBeNull()
    expect(
      document.querySelector('[data-slot="dialog-footer"] button')?.textContent,
    ).toBe("Save")

    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Close defaults" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(document.querySelector('[data-slot="sheet-close"]')).not.toBeNull()

    await page.viewport(390, 844)
    await expect
      .element(page.getByRole("dialog", { name: "Close defaults" }))
      .toHaveAttribute("data-surface", "drawer")
    expect(document.querySelector('[data-slot="drawer-close"]')).toBeNull()

    await defaultsView.unmount()

    // 2. Per-Surface Content showCloseButton map + Footer showCloseButton={true}
    await page.viewport(1200, 800)
    await render(
      <SysthemeDialog
        sheetSurface={sheetSurface}
        defaultOpen
        responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
      >
        <SysthemeDialogTrigger>Reopen</SysthemeDialogTrigger>
        <SysthemeDialogContent showCloseButton={{ dialog: false, sheet: true }}>
          <SysthemeDialogHeader>
            <SysthemeDialogTitle>Mapped close</SysthemeDialogTitle>
          </SysthemeDialogHeader>
          <SysthemeDialogFooter showCloseButton />
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )

    // On dialog: corner close hidden by map, footer close rendered by host DialogFooter
    await expect
      .element(page.getByRole("dialog", { name: "Mapped close" }))
      .toHaveAttribute("data-surface", "dialog")
    expect(
      document.querySelector(
        '[data-slot="dialog-content"] > [data-slot="dialog-close"]',
      ),
    ).toBeNull()
    const dialogFooterClose = page.getByRole("button", { name: "Close" })
    await expect.element(dialogFooterClose).toBeVisible()

    // On sheet: corner close visible via map + footer close rendered via SheetClose + Button
    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Mapped close" }))
      .toHaveAttribute("data-surface", "sheet")
    expect(document.querySelectorAll('[data-slot="sheet-close"]').length).toBe(
      2,
    )

    // On drawer: corner close omitted, footer close rendered via DrawerClose + Button and dismisses drawer
    await page.viewport(390, 844)
    await expect
      .element(page.getByRole("dialog", { name: "Mapped close" }))
      .toHaveAttribute("data-surface", "drawer")
    const drawerFooterClose = document.querySelector(
      '[data-slot="drawer-footer"] [data-slot="drawer-close"]',
    )
    expect(drawerFooterClose).not.toBeNull()
    await page.getByRole("button", { name: "Close" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Mapped close" }))
      .not.toBeInTheDocument()
  })

  it("supports per-Surface modal, disablePointerDismissal overrides, drawerProps (showSwipeHandle + vertical-only snapPoints guard), and onOpenChange eventDetails.cancel()", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    await page.viewport(720, 800)

    let blockClose = true
    const reasons: string[] = []

    function OptionsProbe() {
      const [bgClicks, setBgClicks] = useState(0)
      return (
        <div>
          <Button type="button" onClick={() => setBgClicks((n) => n + 1)}>
            Outside ({bgClicks})
          </Button>
          <SysthemeDialog
            sheetSurface={sheetSurface}
            defaultOpen
            responsive={{
              base: "drawer-bottom",
              sm: "sheet-right",
              lg: "dialog",
            }}
            modal={{ sheet: false, drawer: true, dialog: true }}
            disablePointerDismissal={false}
            sheetProps={{ disablePointerDismissal: true }}
            drawerProps={{
              showSwipeHandle: true,
              snapPoints: [0.5, 1],
              defaultSnapPoint: 0.5,
            }}
            onOpenChange={(
              nextOpen: boolean,
              details: SysthemeDialogChangeEventDetails,
            ) => {
              reasons.push(`${nextOpen}:${details.reason}`)
              if (!nextOpen && blockClose) {
                details.cancel()
              }
            }}
          >
            <SysthemeDialogContent>
              <SysthemeDialogHeader>
                <SysthemeDialogTitle>Options dialog</SysthemeDialogTitle>
              </SysthemeDialogHeader>
              <p>Configured options</p>
            </SysthemeDialogContent>
          </SysthemeDialog>
        </div>
      )
    }

    const optionsView = await render(<OptionsProbe />)
    const dialog = page.getByRole("dialog", { name: "Options dialog" })
    await expect.element(dialog).toHaveAttribute("data-surface", "sheet")

    // modal={{ sheet: false }} hides stock SheetOverlay via CSS :has(~) and sheetProps.disablePointerDismissal prevents outside click close
    const hiddenSheetOverlay = document.querySelector<HTMLElement>(
      '[data-slot="sheet-overlay"]',
    )
    expect(hiddenSheetOverlay).not.toBeNull()
    expect(getComputedStyle(hiddenSheetOverlay!).display).toBe("none")
    await page.getByRole("button", { name: "Outside (0)" }).click()
    await expect
      .element(page.getByRole("button", { name: "Outside (1)" }))
      .toBeVisible()
    await expect.element(dialog).toBeVisible()

    // Switch to vertical Drawer -> swipe handle + snap points apply cleanly with zero warnings
    await page.viewport(390, 844)
    await expect.element(dialog).toHaveAttribute("data-surface", "drawer")
    expect(
      document.querySelector('[data-slot="drawer-swipe-handle"]'),
    ).not.toBeNull()
    expect(
      document
        .querySelector('[data-slot="drawer-popup"]')
        ?.hasAttribute("data-snap-points"),
    ).toBe(true)

    // onOpenChange eventDetails.cancel() vetoes Escape dismissal
    await userEvent.keyboard("{Escape}")
    await nextFrames(2)
    expect(reasons).toContain("false:escape-key")
    await expect.element(dialog).toBeVisible()

    // Allowing close dismisses cleanly
    blockClose = false
    await userEvent.keyboard("{Escape}")
    await expect.element(dialog).not.toBeInTheDocument()
    expect(warnSpy).not.toHaveBeenCalled()

    await optionsView.unmount()

    // Horizontal-only Drawer with snapPoints strips snapPoints and emits one-time dev warning
    await page.viewport(390, 844)
    await render(
      <SysthemeDialog
        defaultOpen
        responsive={{
          base: "drawer-left",
          lg: "dialog",
        }}
        drawerProps={{ snapPoints: [0.5, 1] }}
      >
        <SysthemeDialogContent>
          <SysthemeDialogTitle>Horizontal drawer</SysthemeDialogTitle>
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )

    await nextFrames(3)
    const popup = document.querySelector('[data-slot="drawer-popup"]')
    expect(popup?.hasAttribute("data-snap-points")).toBe(false)
    expect(
      document.querySelector('[data-slot="drawer-swipe-handle"]'),
    ).toBeNull()
    const snapWarnings = warnSpy.mock.calls.filter(([msg]) =>
      String(msg).includes("snapPoints"),
    )
    expect(snapWarnings).toHaveLength(1)
  })

  it("supports detached createAdaptiveOverlayHandle (open(triggerId), open(null), openWithPayload) across all 3 Surfaces and live swaps", async () => {
    await page.viewport(1200, 800)

    type ItemPayload = { readonly id: string; readonly label: string }
    const handle = createAdaptiveOverlayHandle<ItemPayload>()

    await render(
      <div>
        <SysthemeDialogTrigger
          handle={handle}
          id="trigger-one"
          payload={{ id: "one", label: "First item" }}
          render={<Button variant="outline" />}
        >
          Open First
        </SysthemeDialogTrigger>
        <SysthemeDialogTrigger
          handle={handle}
          id="trigger-two"
          payload={{ id: "two", label: "Second item" }}
          render={<Button variant="outline" />}
        >
          Open Second
        </SysthemeDialogTrigger>
        <Button
          type="button"
          onClick={() =>
            handle.openWithPayload({ id: "direct", label: "Direct payload" })
          }
        >
          Open Direct
        </Button>
        <Button type="button" onClick={() => handle.open(null)}>
          Open Empty
        </Button>

        <SysthemeDialog
          sheetSurface={sheetSurface}
          handle={handle}
          responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
        >
          {({ payload }) => (
            <SysthemeDialogContent>
              <SysthemeDialogHeader>
                <SysthemeDialogTitle>
                  {payload ? payload.label : "Unanchored dialog"}
                </SysthemeDialogTitle>
              </SysthemeDialogHeader>
              <p data-testid="detached-payload">{payload?.id ?? "none"}</p>
            </SysthemeDialogContent>
          )}
        </SysthemeDialog>
      </div>,
    )

    const firstTrigger = page.getByRole("button", { name: "Open First" })

    // 1. Click detached trigger on Dialog -> resize to Drawer -> Escape restores focus to first trigger
    await firstTrigger.click()
    await expect
      .element(page.getByRole("dialog", { name: "First item" }))
      .toHaveAttribute("data-surface", "dialog")
    await expect
      .element(page.getByTestId("detached-payload"))
      .toHaveTextContent("one")

    await page.viewport(390, 844)
    await expect
      .element(page.getByRole("dialog", { name: "First item" }))
      .toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByTestId("detached-payload"))
      .toHaveTextContent("one")

    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByRole("dialog", { name: "First item" }))
      .not.toBeInTheDocument()
    await expect.element(firstTrigger).toHaveFocus()

    // 2. Imperative open(triggerId) on Drawer -> swap to Sheet
    handle.open("trigger-two")
    await expect
      .element(page.getByRole("dialog", { name: "Second item" }))
      .toHaveAttribute("data-surface", "drawer")
    await expect
      .element(page.getByTestId("detached-payload"))
      .toHaveTextContent("two")

    await page.viewport(720, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Second item" }))
      .toHaveAttribute("data-surface", "sheet")
    await expect
      .element(page.getByTestId("detached-payload"))
      .toHaveTextContent("two")

    handle.close()
    await expect
      .element(page.getByRole("dialog", { name: "Second item" }))
      .not.toBeInTheDocument()

    // 3. openWithPayload survives swap across Surfaces
    await page.getByRole("button", { name: "Open Direct" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Direct payload" }))
      .toHaveAttribute("data-surface", "sheet")

    await page.viewport(1200, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Direct payload" }))
      .toHaveAttribute("data-surface", "dialog")
    await expect
      .element(page.getByTestId("detached-payload"))
      .toHaveTextContent("direct")

    handle.close()
    await expect
      .element(page.getByRole("dialog", { name: "Direct payload" }))
      .not.toBeInTheDocument()

    // 4. open(null) opens unanchored with no payload
    await page.getByRole("button", { name: "Open Empty" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Unanchored dialog" }))
      .toBeVisible()
    await expect
      .element(page.getByTestId("detached-payload"))
      .toHaveTextContent("none")
  })

  it("preserves Base UI render prop and nativeButton semantics across Trigger, Close, Title, Description, and Content", async () => {
    await page.viewport(1200, 800)

    await render(
      <SysthemeDialog responsive="md">
        <SysthemeDialogTrigger
          nativeButton={false}
          render={<span role="button" tabIndex={0} data-testid="custom-trig" />}
        >
          Custom trigger
        </SysthemeDialogTrigger>
        <SysthemeDialogContent
          render={(props, state) => (
            <section
              {...props}
              data-testid="custom-popup"
              data-custom-open={String(state.open)}
            />
          )}
        >
          <SysthemeDialogTitle render={<h3 data-testid="custom-title" />}>
            Custom heading
          </SysthemeDialogTitle>
          <SysthemeDialogDescription render={<div data-testid="custom-desc" />}>
            Custom description
          </SysthemeDialogDescription>
          <SysthemeDialogClose
            nativeButton={false}
            render={<span role="button" tabIndex={0} data-testid="custom-x" />}
          >
            Done
          </SysthemeDialogClose>
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )

    const trig = page.getByTestId("custom-trig")
    await expect.element(trig).toBeVisible()
    expect(document.querySelector('[data-testid="custom-trig"]')?.tagName).toBe(
      "SPAN",
    )

    await trig.click()
    const popup = page.getByTestId("custom-popup")
    await expect.element(popup).toHaveAttribute("data-custom-open", "true")
    expect(
      document.querySelector('[data-testid="custom-popup"]')?.tagName,
    ).toBe("SECTION")
    expect(
      document.querySelector('[data-testid="custom-title"]')?.tagName,
    ).toBe("H3")
    expect(document.querySelector('[data-testid="custom-desc"]')?.tagName).toBe(
      "DIV",
    )
    expect(document.querySelector('[data-testid="custom-x"]')?.tagName).toBe(
      "SPAN",
    )

    await page.getByTestId("custom-x").click()
    await expect.element(popup).not.toBeInTheDocument()
  })

  it("emits a one-time dev warning when an open dialog lacks Title, aria-label, and aria-labelledby without injecting hardcoded English text", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
    await page.viewport(1200, 800)

    const unnamedView = await render(
      <SysthemeDialog defaultOpen responsive="md">
        <SysthemeDialogContent>
          <p>Unnamed dialog body</p>
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )

    await nextFrames(4)
    const nameWarnings = warnSpy.mock.calls.filter(([msg]) =>
      String(msg).includes("accessible name"),
    )
    expect(nameWarnings).toHaveLength(1)

    const popup = document.querySelector('[data-slot="dialog-content"]')
    expect(popup?.getAttribute("aria-label")).toBeNull()
    expect(popup?.getAttribute("aria-labelledby")).toBeNull()

    await unnamedView.unmount()
    warnSpy.mockClear()

    // Providing aria-label satisfies accessible naming with zero warnings
    await render(
      <SysthemeDialog defaultOpen responsive="md">
        <SysthemeDialogContent aria-label="Localized label">
          <p>Named via aria-label</p>
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )

    await nextFrames(4)
    expect(warnSpy).not.toHaveBeenCalled()
    await expect
      .element(page.getByRole("dialog", { name: "Localized label" }))
      .toBeVisible()
  })

  it("renders runnable SysthemeDialogDemo across desktop, tablet, and phone viewports with form submit and zero axe violations", async () => {
    await page.viewport(1200, 800)

    await render(<SysthemeDialogDemo />)

    const trigger = page.getByRole("button", { name: "Edit Profile" })
    await trigger.click()

    const dialog = page.getByRole("dialog", { name: "Edit Profile" })
    await expect.element(dialog).toHaveAttribute("data-surface", "dialog")
    expect((await runAxe(document.body)).violations).toEqual([])

    const nameInput = page.getByLabelText("Display name").element()
    const emailInput = page.getByLabelText("Email address").element()
    expect(nameInput.getAttribute("name")).toBe("name")
    expect(nameInput.getAttribute("autocomplete")).toBe("name")
    expect(nameInput.getAttribute("spellcheck")).toBe("false")
    expect(emailInput.getAttribute("name")).toBe("email")
    expect(emailInput.getAttribute("autocomplete")).toBe("email")
    expect(emailInput.getAttribute("spellcheck")).toBe("false")

    // Verify scrollable body preserves focus-ring clearance (>= 3px for ring-3) on all 3 Surfaces
    const assertBodyFocusRingClearance = () => {
      const inputs = document.querySelectorAll<HTMLInputElement>(
        '[data-slot="systheme-dialog-body"] input',
      )
      expect(inputs.length).toBeGreaterThanOrEqual(2)
      for (const input of inputs) {
        expectFocusRingUnclipped(input)
      }
    }

    assertBodyFocusRingClearance()

    await page.viewport(720, 800)
    await expect.element(dialog).toHaveAttribute("data-surface", "sheet")
    expect((await runAxe(document.body)).violations).toEqual([])
    assertBodyFocusRingClearance()

    await page.viewport(390, 844)
    await expect.element(dialog).toHaveAttribute("data-surface", "drawer")
    expect((await runAxe(document.body)).violations).toEqual([])
    assertBodyFocusRingClearance()

    await page.getByRole("button", { name: "Save Changes" }).click()
    await expect.element(dialog).not.toBeInTheDocument()
  })

  it("honors ResponsiveProvider Top Drawer / Left Sheet defaultEdge preset in SysthemeDialogDemo", async () => {
    await page.viewport(390, 844)
    const view = await render(
      <ResponsiveProvider
        defaultResponsive="md"
        defaultEdge={{ drawer: "top", sheet: "left" }}
      >
        <SysthemeDialogDemo />
      </ResponsiveProvider>,
    )

    try {
      await page.getByRole("button", { name: "Edit Profile" }).click()
      const dialog = page.getByRole("dialog", { name: "Edit Profile" })
      await expect.element(dialog).toHaveAttribute("data-surface", "drawer")
      await expect.element(dialog).toHaveAttribute("data-edge", "top")

      await page.viewport(720, 800)
      await expect.element(dialog).toHaveAttribute("data-surface", "sheet")
      await expect.element(dialog).toHaveAttribute("data-edge", "left")

      await page.getByRole("button", { name: "Cancel" }).click()
      await expect.element(dialog).not.toBeInTheDocument()
    } finally {
      await view.unmount()
    }
  })

  it("scrolls tall SysthemeDialogBody within a viewport-bounded dialog Native Surface with pinned Header, reachable Footer, and zero extra DOM wrappers", async () => {
    await page.viewport(1024, 600)
    const view = await render(
      <SysthemeDialog responsive="base" defaultOpen>
        <SysthemeDialogContent>
          <SysthemeDialogHeader>
            <SysthemeDialogTitle>Tall native dialog</SysthemeDialogTitle>
            <SysthemeDialogDescription>
              Viewport bounded scroll test
            </SysthemeDialogDescription>
          </SysthemeDialogHeader>
          <SysthemeDialogBody tabIndex={0}>
            <div className="space-y-4">
              {Array.from({ length: 40 }, (_, idx) => (
                <p key={idx}>Scrollable paragraph item {idx + 1}</p>
              ))}
            </div>
          </SysthemeDialogBody>
          <SysthemeDialogFooter>
            <SysthemeDialogClose render={<Button variant="outline" />}>
              Dismiss
            </SysthemeDialogClose>
            <Button type="button">Confirm</Button>
          </SysthemeDialogFooter>
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )

    try {
      const dialog = document.querySelector<HTMLElement>(
        '[data-slot="dialog-content"]',
      )!
      const header = document.querySelector<HTMLElement>(
        '[data-slot="dialog-header"]',
      )!
      const body = document.querySelector<HTMLElement>(
        '[data-slot="systheme-dialog-body"]',
      )!
      const footer = document.querySelector<HTMLElement>(
        '[data-slot="dialog-footer"]',
      )!

      expect(dialog).not.toBeNull()
      // Zero extra wrapper DOM nodes inside stock DialogContent
      expect(body.parentElement).toBe(dialog)
      expect(header.parentElement).toBe(dialog)
      expect(footer.parentElement).toBe(dialog)

      // Viewport-bounded height: dialog and footer stay inside the viewport
      const dialogRect = dialog.getBoundingClientRect()
      const headerRect = header.getBoundingClientRect()
      const footerRect = footer.getBoundingClientRect()
      expect(dialogRect.height).toBeLessThanOrEqual(window.innerHeight)
      expect(headerRect.top).toBeGreaterThanOrEqual(0)
      expect(footerRect.bottom).toBeLessThanOrEqual(window.innerHeight)
      expect(getComputedStyle(header).flexShrink).toBe("0")
      expect(getComputedStyle(footer).flexShrink).toBe("0")

      // Body actually scrolls vertically
      expect(body.scrollHeight).toBeGreaterThan(body.clientHeight)
      body.scrollTop = 200
      expect(body.scrollTop).toBeGreaterThan(0)

      expect((await runAxe(document.body)).violations).toEqual([])
    } finally {
      await view.unmount()
    }
  })

  it("hides DialogOverlay via CSS :has(~) on modal=false and modal='trap-focus', dismisses trap-focus on outside press, and syncs Description render id", async () => {
    await page.viewport(1200, 800)

    function NonModalDialogFixture({
      modalMode,
      disablePointerDismissal = false,
    }: {
      readonly modalMode: false | "trap-focus"
      readonly disablePointerDismissal?: boolean
    }) {
      const [bgClicks, setBgClicks] = useState(0)
      return (
        <div>
          <Button
            type="button"
            data-testid="dialog-page-button"
            onClick={() => setBgClicks((n) => n + 1)}
          >
            Page button ({bgClicks})
          </Button>
          <SysthemeDialog
            defaultOpen
            responsive="base"
            modal={modalMode}
            disablePointerDismissal={disablePointerDismissal}
          >
            <SysthemeDialogContent>
              <SysthemeDialogHeader>
                <SysthemeDialogTitle>Non-modal Dialog</SysthemeDialogTitle>
                <SysthemeDialogDescription
                  render={(props) => (
                    <p {...props} id="custom-dialog-desc-id" />
                  )}
                >
                  Interactive background description
                </SysthemeDialogDescription>
              </SysthemeDialogHeader>
            </SysthemeDialogContent>
          </SysthemeDialog>
        </div>
      )
    }

    // 1. modal={false} with disablePointerDismissal keeps background clickable and syncs Description render id
    const nonModalView = await render(
      <NonModalDialogFixture modalMode={false} disablePointerDismissal />,
    )
    const nonModalDialog = page.getByRole("dialog", {
      name: "Non-modal Dialog",
    })
    await expect.element(nonModalDialog).toBeVisible()
    await expect.element(nonModalDialog).toHaveAttribute("data-non-modal", "")
    await expect
      .element(nonModalDialog)
      .toHaveAttribute("aria-describedby", "custom-dialog-desc-id")
    const hiddenDialogOverlay = document.querySelector<HTMLElement>(
      '[data-slot="dialog-overlay"]',
    )
    expect(hiddenDialogOverlay).not.toBeNull()
    expect(getComputedStyle(hiddenDialogOverlay!).display).toBe("none")

    await page.getByRole("button", { name: "Page button (0)" }).click()
    await expect
      .element(page.getByRole("button", { name: "Page button (1)" }))
      .toBeVisible()
    await expect.element(nonModalDialog).toBeVisible()
    await nonModalView.unmount()

    // 2. modal="trap-focus" hides backdrop AND dismisses on outside click when !disablePointerDismissal
    const trapFocusView = await render(
      <NonModalDialogFixture modalMode="trap-focus" />,
    )
    const trapDialog = page.getByRole("dialog", { name: "Non-modal Dialog" })
    await expect.element(trapDialog).toBeVisible()
    await expect.element(trapDialog).toHaveAttribute("data-non-modal", "")
    const trapOverlay = document.querySelector<HTMLElement>(
      '[data-slot="dialog-overlay"]',
    )
    expect(trapOverlay).not.toBeNull()
    expect(getComputedStyle(trapOverlay!).display).toBe("none")

    // Under modal="trap-focus", FloatingFocusManager marks outside elements aria-hidden
    // while keeping them pointer-clickable; click via testid to verify outside-press dismiss + click-through.
    await page.getByTestId("dialog-page-button").click()
    await expect
      .element(page.getByRole("button", { name: "Page button (1)" }))
      .toBeVisible()
    await expect.element(trapDialog).not.toBeInTheDocument()
    await trapFocusView.unmount()
  })

  it("hardens unstructured dialog scroll, header pe-12, coarse 44px targets, reduced-motion backdrop, focus, and split context", async () => {
    await page.viewport(1024, 520)

    function FocusAndScrollHarness() {
      const inputRef = useRef<HTMLInputElement | null>(null)
      const finalFocusRef = useRef<HTMLButtonElement | null>(null)
      return (
        <div>
          <Button ref={finalFocusRef} type="button">
            Restore target
          </Button>
          <SysthemeDialog
            sheetSurface={sheetSurface}
            responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
          >
            <SysthemeDialogTrigger render={<Button variant="outline" />}>
              Open hardened dialog
            </SysthemeDialogTrigger>
            <SysthemeDialogContent
              initialFocus={inputRef}
              finalFocus={finalFocusRef}
            >
              <SysthemeDialogHeader>
                <SysthemeDialogTitle>
                  A very long SysthemeDialog title that must clear the corner
                  close button
                </SysthemeDialogTitle>
              </SysthemeDialogHeader>
              <input
                ref={inputRef}
                aria-label="Focused dialog input"
                defaultValue="initial"
              />
              <div style={{ minHeight: "1200px" }}>
                Tall unstructured content
              </div>
              <SysthemeDialogFooter showCloseButton />
            </SysthemeDialogContent>
          </SysthemeDialog>
        </div>
      )
    }

    const view = await render(<FocusAndScrollHarness />)
    await page.getByRole("button", { name: "Open hardened dialog" }).click()
    await waitForSettledOpacity('[data-slot="dialog-content"]')

    const dialogEl = document.querySelector<HTMLElement>(
      '[data-slot="dialog-content"]',
    )!
    const headerEl = document.querySelector<HTMLElement>(
      '[data-slot="dialog-header"]',
    )!
    const titleEl = document.querySelector<HTMLElement>(
      '[data-slot="dialog-title"]',
    )!
    const cornerClose = dialogEl.querySelector<HTMLElement>(
      ':scope > [data-slot="dialog-close"]',
    )!
    const footerClose = dialogEl.querySelector<HTMLElement>(
      '[data-slot="dialog-footer"] [data-slot="dialog-close"]',
    )!

    // 1. initialFocus lands on inputRef
    await expect
      .element(page.getByLabelText("Focused dialog input"))
      .toHaveFocus()

    // 2. Unstructured dialog scrolls with overflow-y: auto & overscroll-behavior-y: contain
    expect(getComputedStyle(dialogEl).overflowY).toBe("auto")
    expect(getComputedStyle(dialogEl).overscrollBehaviorY).toBe("contain")
    expect(dialogEl.scrollHeight).toBeGreaterThan(dialogEl.clientHeight)
    dialogEl.scrollTop = 200
    expect(dialogEl.scrollTop).toBeGreaterThan(0)

    // 3. Header reserves 48px inline-end clearance (pe-12) so title clears corner close button
    expect(headerEl.hasAttribute("data-has-close")).toBe(true)
    expect(parsePx(getComputedStyle(headerEl).paddingRight)).toBe(48)
    expect(titleEl.getBoundingClientRect().right).toBeLessThanOrEqual(
      cornerClose.getBoundingClientRect().left + 1,
    )

    // 4. Coarse pointer expands stock dialog-close::after AND footer showCloseButton to >= 44x44px
    //    and prefers-reduced-motion zeroes dialog-overlay motion
    if (supportsCdp()) {
      await emulateCoarseTouch(1024, 520)
      const cornerAfter = getComputedStyle(cornerClose, "::after")
      expect(cornerAfter.content).not.toBe("none")
      expect(parsePx(cornerAfter.width)).toBeGreaterThanOrEqual(44)
      expect(parsePx(cornerAfter.height)).toBeGreaterThanOrEqual(44)

      const footerRect = footerClose.getBoundingClientRect()
      expect(footerRect.height).toBeGreaterThanOrEqual(44)
      expect(footerRect.width).toBeGreaterThanOrEqual(44)

      await emulateReducedMotion("reduce")
      const overlayEl = document.querySelector<HTMLElement>(
        '[data-slot="dialog-overlay"]',
      )!
      const overlayStyle = getComputedStyle(overlayEl)
      expect(overlayStyle.animationName).toBe("none")
      expect(overlayStyle.animationDuration).toBe("0s")
      expect(overlayStyle.transitionProperty).toBe("none")
      expect(overlayStyle.transitionDuration).toBe("0s")
      await resetEmulation()
    }

    expect((await runAxe(document.body)).violations).toEqual([])

    // 5. Closing via footer close restores focus to custom finalFocusRef
    await footerClose.click()
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
    await expect
      .element(page.getByRole("button", { name: "Restore target" }))
      .toHaveFocus()

    await view.unmount()

    // 6. Header omits pe-12 when showCloseButton is disabled on dialog
    const noCloseView = await render(
      <SysthemeDialog defaultOpen responsive="base">
        <SysthemeDialogContent showCloseButton={{ dialog: false }}>
          <SysthemeDialogHeader>
            <SysthemeDialogTitle>No corner close</SysthemeDialogTitle>
          </SysthemeDialogHeader>
          <p>Body</p>
        </SysthemeDialogContent>
      </SysthemeDialog>,
    )
    await waitForSettledOpacity('[data-slot="dialog-content"]')
    const noCloseHeader = document.querySelector<HTMLElement>(
      '[data-slot="dialog-header"]',
    )!
    expect(noCloseHeader.hasAttribute("data-has-close")).toBe(false)
    expect(parsePx(getComputedStyle(noCloseHeader).paddingRight)).toBe(0)
    await noCloseView.unmount()

    // 7. Split overlay contexts isolate SysthemeDialogContent from unrelated detached handle payload updates
    const handle = createAdaptiveOverlayHandle<{ readonly label: string }>()
    let contentRenders = 0
    const StaticDialogContent = memo(function StaticDialogContent() {
      return (
        <Profiler
          id="dialog-content-split-context"
          onRender={() => {
            contentRenders += 1
          }}
        >
          <SysthemeDialogContent>
            <SysthemeDialogHeader>
              <SysthemeDialogTitle>Split context dialog</SysthemeDialogTitle>
            </SysthemeDialogHeader>
            <p>Static dialog content</p>
          </SysthemeDialogContent>
        </Profiler>
      )
    })

    const splitView = await render(
      <div>
        <SysthemeDialogTrigger
          handle={handle}
          id="split-a"
          payload={{ label: "A" }}
          render={<Button variant="outline" />}
        >
          Trigger A
        </SysthemeDialogTrigger>
        <SysthemeDialogTrigger
          handle={handle}
          id="split-b"
          payload={{ label: "B" }}
          render={<Button variant="outline" />}
        >
          Trigger B
        </SysthemeDialogTrigger>
        <SysthemeDialog handle={handle} responsive="base">
          <StaticDialogContent />
        </SysthemeDialog>
      </div>,
    )
    await page.getByRole("button", { name: "Trigger A" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "Split context dialog" }))
      .toBeVisible()
    await nextFrames(2)
    const rendersAfterOpen = contentRenders
    handle.openWithPayload({ label: "B" })
    await nextFrames(2)
    expect(contentRenders).toBe(rendersAfterOpen)
    await splitView.unmount()
  })
})
