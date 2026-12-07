import { startTransition, useCallback, useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  ResponsiveCommandEmpty,
  ResponsiveCommandFooter,
  ResponsiveCommandGroup,
  ResponsiveCommandInput,
  ResponsiveCommandItem,
  ResponsiveCommandList,
  ResponsiveCommandSeparator,
  ResponsiveCommandShortcut,
} from "@/components/ui/responsive-command"
import {
  ResponsiveCommandBreadcrumb,
  ResponsiveCommandDialog,
  ResponsiveCommandDialogContent,
  ResponsiveCommandPage,
  ResponsiveCommandPageTrigger,
  ResponsiveCommandTrigger,
  type ResponsiveCommandDialogProps,
} from "@/components/ui/responsive-command-dialog"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"
import { ResponsiveCommandDialogDemo } from "../../../registry/base/examples/pickers/responsive-command-dialog-demo"
import { runAxe } from "../../setup/axe"
import {
  dispatchTouchDrag,
  dispatchTouchTap,
  dispatchVerticalSwipeDismiss,
  emulateCoarseTouch,
  emulateSafeAreaInsets,
  expectFocusRingUnclipped,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"

function dispatchModK(): void {
  const isMac = /mac|iphone|ipad|ipod/i.test(navigator.platform)
  window.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "k",
      bubbles: true,
      cancelable: true,
      ...(isMac ? { metaKey: true } : { ctrlKey: true }),
    }),
  )
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

const LONG_ITEMS = Array.from({ length: 40 }, (_, i) => `Command ${i + 1}`)

function PaletteHarness({
  shortcut,
  responsive = { base: "drawer", sm: "sheet", lg: "dialog" },
  drawerProps,
  sheetProps,
  defaultOpen,
  onSelect,
  includeLongList = false,
  listClassName,
}: {
  readonly shortcut?: ResponsiveCommandDialogProps["shortcut"]
  readonly responsive?: ResponsiveCommandDialogProps["responsive"]
  readonly drawerProps?: ResponsiveCommandDialogProps["drawerProps"]
  readonly sheetProps?: ResponsiveCommandDialogProps["sheetProps"]
  readonly defaultOpen?: boolean
  readonly onSelect?: (value: string) => void
  readonly includeLongList?: boolean
  readonly listClassName?: string
}) {
  const [open, setOpen] = useState(defaultOpen ?? false)

  return (
    <main data-testid="palette-state" data-open={String(open)} className="p-4">
      <ResponsiveCommandDialog
        open={open}
        onOpenChange={setOpen}
        shortcut={shortcut}
        responsive={responsive}
        drawerProps={drawerProps}
        sheetProps={sheetProps}
      >
        <ResponsiveCommandTrigger
          render={<Button variant="outline" data-testid="palette-trigger" />}
        >
          Open Palette
        </ResponsiveCommandTrigger>
        <ResponsiveCommandDialogContent>
          <ResponsiveCommandInput
            data-testid="palette-input"
            placeholder="Type a command or search..."
          />
          <ResponsiveCommandBreadcrumb data-testid="palette-breadcrumb" />
          <ResponsiveCommandList
            data-testid="palette-list"
            className={listClassName}
          >
            <ResponsiveCommandPage>
              <ResponsiveCommandGroup heading="Actions">
                <ResponsiveCommandItem
                  data-testid="item-calendar"
                  value="calendar"
                  onSelect={onSelect}
                >
                  Calendar
                  <ResponsiveCommandShortcut data-testid="palette-shortcut">
                    ⌘C
                  </ResponsiveCommandShortcut>
                </ResponsiveCommandItem>
                <ResponsiveCommandItem
                  data-testid="item-pin"
                  value="pin"
                  closeOnSelect={false}
                  onSelect={onSelect}
                >
                  Pin Workspace (Stay Open)
                </ResponsiveCommandItem>
                <ResponsiveCommandPageTrigger
                  data-testid="trigger-theme"
                  page="theme"
                  pageLabel="Theme"
                  value="change theme"
                >
                  Change Theme
                </ResponsiveCommandPageTrigger>
              </ResponsiveCommandGroup>
              {includeLongList ? (
                <>
                  <ResponsiveCommandSeparator />
                  <ResponsiveCommandGroup heading="All Commands">
                    {LONG_ITEMS.map((label) => (
                      <ResponsiveCommandItem
                        key={label}
                        value={label.toLowerCase()}
                        onSelect={onSelect}
                      >
                        {label}
                      </ResponsiveCommandItem>
                    ))}
                  </ResponsiveCommandGroup>
                </>
              ) : null}
            </ResponsiveCommandPage>

            <ResponsiveCommandPage page="theme">
              <ResponsiveCommandGroup heading="Appearance">
                <ResponsiveCommandItem
                  data-testid="item-dark"
                  value="dark"
                  onSelect={onSelect}
                >
                  Dark
                </ResponsiveCommandItem>
                <ResponsiveCommandItem
                  data-testid="item-light"
                  value="light"
                  onSelect={onSelect}
                >
                  Light
                </ResponsiveCommandItem>
                <ResponsiveCommandPageTrigger
                  data-testid="trigger-accent"
                  page="accent"
                  pageLabel="Accent"
                  value="accent color"
                >
                  Accent Color
                </ResponsiveCommandPageTrigger>
              </ResponsiveCommandGroup>
            </ResponsiveCommandPage>

            <ResponsiveCommandPage page="accent">
              <ResponsiveCommandGroup heading="Accent">
                <ResponsiveCommandItem
                  data-testid="item-slate"
                  value="slate"
                  onSelect={onSelect}
                >
                  Slate
                </ResponsiveCommandItem>
              </ResponsiveCommandGroup>
            </ResponsiveCommandPage>
          </ResponsiveCommandList>
          <ResponsiveCommandEmpty data-testid="palette-empty">
            No results found.
          </ResponsiveCommandEmpty>
          <ResponsiveCommandFooter data-testid="palette-footer">
            <span>↑↓ Navigate · Esc Close</span>
          </ResponsiveCommandFooter>
        </ResponsiveCommandDialogContent>
      </ResponsiveCommandDialog>
    </main>
  )
}

describe("ResponsiveCommandDialog", () => {
  it("hydrates SSR renderToString markup with zero console errors or warnings", async () => {
    await page.viewport(1024, 768)
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    const element = (
      <ResponsiveCommandDialog shortcut="mod+k">
        <ResponsiveCommandTrigger render={<Button variant="outline" />}>
          Hydrated Palette
        </ResponsiveCommandTrigger>
        <ResponsiveCommandDialogContent>
          <ResponsiveCommandInput
            data-testid="hydrated-input"
            placeholder="Search..."
          />
          <ResponsiveCommandList>
            <ResponsiveCommandItem value="alpha">Alpha</ResponsiveCommandItem>
          </ResponsiveCommandList>
          <ResponsiveCommandEmpty>No results.</ResponsiveCommandEmpty>
        </ResponsiveCommandDialogContent>
      </ResponsiveCommandDialog>
    )

    const container = document.createElement("div")
    container.innerHTML = renderToString(element)
    document.body.appendChild(container)

    const root = hydrateRoot(container, element)
    try {
      await nextFrames(4)
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()

      await page.getByRole("button", { name: "Hydrated Palette" }).click()
      await expect
        .element(page.getByRole("dialog", { name: "Command Palette" }))
        .toHaveAttribute("data-surface", "dialog")
    } finally {
      root.unmount()
      container.remove()
    }
  })

  it("adapts across dialog, sheet, and drawer with drawerProps/sheetProps pass-through, closeOnSelect default vs false, and zero axe violations", async () => {
    const selected: string[] = []
    await page.viewport(1200, 800)

    const view = await render(
      <div>
        <button type="button" data-testid="outside-btn">
          Outside
        </button>
        <PaletteHarness
          drawerProps={{
            showSwipeHandle: true,
            snapPoints: [0.6, 1],
            defaultSnapPoint: 1,
          }}
          sheetProps={{ disablePointerDismissal: true }}
          onSelect={(val) => {
            selected.push(val)
          }}
        />
      </div>,
    )

    // 1. Desktop (1200px) -> "dialog" with sr-only default "Command Palette" title and zero axe violations.
    await page.getByTestId("palette-trigger").click()
    const dialog = page.getByRole("dialog", { name: "Command Palette" })
    await expect.element(dialog).toHaveAttribute("data-surface", "dialog")
    await expect.element(dialog).toHaveAttribute("data-slot", "dialog-content")
    expect((await runAxe(document.body)).violations).toEqual([])

    // closeOnSelect={false} keeps palette open while firing onSelect.
    await page.getByTestId("item-pin").click()
    expect(selected).toEqual(["pin"])
    await expect.element(dialog).toBeVisible()

    // closeOnSelect defaults to true inside ResponsiveCommandDialog -> closes overlay.
    await page.getByTestId("item-calendar").click()
    expect(selected).toEqual(["pin", "calendar"])
    await expect.element(dialog).not.toBeInTheDocument()

    // 2. Tablet (720px) -> "sheet" with sheetProps.disablePointerDismissal pass-through and zero axe violations.
    await page.viewport(720, 800)
    await page.getByTestId("palette-trigger").click()
    await expect.element(dialog).toHaveAttribute("data-surface", "sheet")
    await expect.element(dialog).toHaveAttribute("data-slot", "sheet-content")
    expect((await runAxe(document.body)).violations).toEqual([])

    // Clicking outside backdrop does NOT dismiss because sheetProps.disablePointerDismissal={true}.
    const sheetOverlay = document.querySelector(
      '[data-slot="sheet-overlay"]',
    ) as HTMLElement
    sheetOverlay.dispatchEvent(
      new PointerEvent("pointerdown", { bubbles: true, button: 0 }),
    )
    sheetOverlay.click()
    await nextFrames(3)
    await expect.element(dialog).toBeVisible()

    // 3. Phone (390px) -> "drawer" with drawerProps.showSwipeHandle & snapPoints pass-through and zero axe violations.
    await page.viewport(390, 844)
    await expect.element(dialog).toHaveAttribute("data-surface", "drawer")
    await expect.element(dialog).toHaveAttribute("data-slot", "drawer-popup")
    expect(
      document.querySelector('[data-slot="drawer-swipe-handle"]'),
    ).not.toBeNull()
    expect(
      document
        .querySelector('[data-slot="drawer-popup"]')
        ?.hasAttribute("data-snap-points"),
    ).toBe(true)
    expect((await runAxe(document.body)).violations).toEqual([])

    await view.unmount()
  })

  it("opens via opt-in ⌘K/Ctrl+K focusing ResponsiveCommandInput, and opens via touch tap on Trigger focusing popupRef without keyboard pop-up", async () => {
    await page.viewport(1200, 800)

    // 1. Without `shortcut`, mod+k does NOT open the palette (opt-in by default).
    const noShortcutView = await render(<PaletteHarness />)
    dispatchModK()
    await nextFrames(2)
    await expect
      .element(page.getByTestId("palette-state"))
      .toHaveAttribute("data-open", "false")
    await noShortcutView.unmount()

    // 2. With `shortcut="mod+k"`, mod+k opens across dialog/sheet/drawer and focuses ResponsiveCommandInput.
    const shortcutView = await render(<PaletteHarness shortcut="mod+k" />)
    dispatchModK()
    await expect
      .poll(
        () =>
          document.activeElement?.getAttribute("data-testid") ===
          "palette-input",
        { timeout: 2000 },
      )
      .toBe(true)
    await expect
      .element(page.getByRole("dialog", { name: "Command Palette" }))
      .toHaveAttribute("data-surface", "dialog")

    // Second mod+k toggles closed.
    dispatchModK()
    await expect
      .poll(
        () =>
          page.getByTestId("palette-state").element().getAttribute("data-open"),
        { timeout: 2000 },
      )
      .toBe("false")

    // Keyboard open via ResponsiveCommandTrigger also focuses ResponsiveCommandInput.
    await page.viewport(390, 844)
    await expect
      .element(page.getByTestId("palette-trigger"))
      .toHaveAttribute("data-surface", "drawer")
    const triggerEl = page
      .getByTestId("palette-trigger")
      .element() as HTMLElement
    triggerEl.focus()
    await userEvent.keyboard("{Enter}")
    await expect
      .poll(
        () =>
          document.activeElement?.getAttribute("data-testid") ===
          "palette-input",
        { timeout: 2000 },
      )
      .toBe(true)
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () =>
          page.getByTestId("palette-state").element().getAttribute("data-open"),
        { timeout: 2000 },
      )
      .toBe("false")

    // 3. Touch tap on ResponsiveCommandTrigger focuses popupRef (NOT inputRef) so mobile virtual keyboard stays closed.
    await emulateCoarseTouch(390, 844, {
      setViewport: false,
      settleFrames: 0,
    })

    await dispatchTouchTap(triggerEl, { enableTouch: false })
    await expect
      .poll(
        () =>
          page.getByTestId("palette-state").element().getAttribute("data-open"),
        { timeout: 2000 },
      )
      .toBe("true")
    await nextFrames(4)

    expect(document.activeElement?.getAttribute("data-slot")).toBe(
      "drawer-popup",
    )
    expect(document.activeElement?.getAttribute("data-testid")).not.toBe(
      "palette-input",
    )

    // Coarse-pointer search input uses 16px (`text-base`) to prevent iOS Safari focus auto-zoom.
    const inputEl = page.getByTestId("palette-input").element() as HTMLElement
    expect(getComputedStyle(inputEl).fontSize).toBe("16px")

    await shortcutView.unmount()
  })

  it("navigates nested sub-pages, clears search/scroll on push, pops on Backspace/Escape, renders >=44px Back, and resets", async () => {
    await page.viewport(1200, 800)
    const view = await render(
      <PaletteHarness shortcut="mod+k" includeLongList />,
    )

    // Open via mod+k on Dialog.
    dispatchModK()
    const input = page.getByTestId("palette-input")
    await expect
      .poll(
        () =>
          document.activeElement?.getAttribute("data-testid") ===
          "palette-input",
        { timeout: 2000 },
      )
      .toBe(true)

    // At root: breadcrumb is not mounted.
    expect(
      document.querySelector('[data-slot="responsive-command-breadcrumb"]'),
    ).toBeNull()

    // Scroll list down and type filter query before pushing sub-page.
    const listEl = page.getByTestId("palette-list").element() as HTMLElement
    listEl.scrollTop = 180
    expect(listEl.scrollTop).toBeGreaterThan(0)
    await userEvent.type(input, "theme")

    // Activate ResponsiveCommandPageTrigger -> pushes "theme", clears search, resets scroll to 0, retains input focus.
    await page.getByTestId("trigger-theme").click()
    await expect.element(page.getByTestId("item-dark")).toBeVisible()
    await expect.element(input).toHaveValue("")
    expect(listEl.scrollTop).toBe(0)
    expect(document.activeElement?.getAttribute("data-testid")).toBe(
      "palette-input",
    )
    await expect.element(page.getByTestId("palette-breadcrumb")).toBeVisible()
    expect((await runAxe(document.body)).violations).toEqual([])

    // Push depth-2 sub-page ("accent").
    await page.getByTestId("trigger-accent").click()
    await expect.element(page.getByTestId("item-slate")).toBeVisible()
    await expect
      .element(page.getByRole("button", { name: "Theme" }))
      .toBeVisible()
    const currentCrumb = document.querySelector(
      '[data-slot="responsive-command-breadcrumb-current"]',
    ) as HTMLElement
    expect(currentCrumb.textContent).toBe("Accent")
    expect(currentCrumb.getAttribute("aria-current")).toBe("page")

    // Clicking the intermediate "Theme" breadcrumb segment jumps straight back to depth 1.
    await page.getByRole("button", { name: "Theme" }).click()
    await expect.element(page.getByTestId("item-dark")).toBeVisible()
    await page.getByTestId("trigger-accent").click()
    await expect.element(page.getByTestId("item-slate")).toBeVisible()

    // Non-empty Backspace edits search text without popping sub-page.
    await userEvent.type(input, "s")
    await expect.element(input).toHaveValue("s")
    await userEvent.keyboard("{Backspace}")
    await expect.element(input).toHaveValue("")
    await expect.element(page.getByTestId("item-slate")).toBeVisible()

    // Empty-search Backspace pops ONE level ("accent" -> "theme").
    await userEvent.keyboard("{Backspace}")
    await expect.element(page.getByTestId("item-dark")).toBeVisible()
    await expect
      .element(page.getByTestId("palette-state"))
      .toHaveAttribute("data-open", "true")

    // Push "accent" again, type query, then press Escape -> pops ONE level via ResponsiveDialog onOpenChange details.cancel()!
    await page.getByTestId("trigger-accent").click()
    await expect.element(page.getByTestId("item-slate")).toBeVisible()
    await userEvent.type(input, "sl")
    await userEvent.keyboard("{Escape}")
    await expect.element(page.getByTestId("item-dark")).toBeVisible()
    await expect.element(input).toHaveValue("")
    await expect
      .element(page.getByTestId("palette-state"))
      .toHaveAttribute("data-open", "true")

    // Second Escape pops from "theme" -> root (still open!).
    await userEvent.keyboard("{Escape}")
    await expect.element(page.getByTestId("item-calendar")).toBeVisible()
    expect(
      document.querySelector('[data-slot="responsive-command-breadcrumb"]'),
    ).toBeNull()
    await expect
      .element(page.getByTestId("palette-state"))
      .toHaveAttribute("data-open", "true")

    // Third Escape at root closes the overlay!
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () =>
          page.getByTestId("palette-state").element().getAttribute("data-open"),
        { timeout: 2000 },
      )
      .toBe("false")

    // Switch to mobile Drawer (390px): verify >= 44px Back button & reset on reopen after closing from sub-page.
    await page.viewport(390, 844)
    dispatchModK()
    await expect.element(page.getByTestId("trigger-theme")).toBeVisible()
    await page.getByTestId("trigger-theme").click()
    await expect.element(page.getByTestId("item-dark")).toBeVisible()

    const backBtn = document.querySelector(
      '[data-slot="responsive-command-breadcrumb-back"]',
    ) as HTMLElement
    expect(backBtn).not.toBeNull()
    expect(backBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect((await runAxe(document.body)).violations).toEqual([])

    // Select item on sub-page (closeOnSelect defaults true) -> closes and resets pages & search on reopen.
    await userEvent.type(input, "da")
    await page.getByTestId("item-dark").click()
    await expect
      .poll(
        () =>
          page.getByTestId("palette-state").element().getAttribute("data-open"),
        { timeout: 2000 },
      )
      .toBe("false")

    // Reopen -> back at root with empty search and no breadcrumb.
    dispatchModK()
    await expect.element(page.getByTestId("item-calendar")).toBeVisible()
    await expect.element(input).toHaveValue("")
    expect(
      document.querySelector('[data-slot="responsive-command-breadcrumb"]'),
    ).toBeNull()

    await view.unmount()
  })

  it("intercepts Android close-watcher on non-root sub-page via ResponsiveDialog onOpenChange details.cancel()", async () => {
    // Verify CloseWatcher interception when Chromium supports CloseWatcher API (or via real Drawer escape).
    await page.viewport(390, 844)
    const view = await render(
      <PaletteHarness shortcut="mod+k" responsive={{ base: "drawer" }} />,
    )

    dispatchModK()
    await expect.element(page.getByTestId("trigger-theme")).toBeVisible()
    await page.getByTestId("trigger-theme").click()
    await expect.element(page.getByTestId("item-dark")).toBeVisible()

    // Non-root Escape on Drawer pops sub-page without closing Drawer.
    await userEvent.keyboard("{Escape}")
    await expect.element(page.getByTestId("item-calendar")).toBeVisible()
    await expect
      .element(page.getByTestId("palette-state"))
      .toHaveAttribute("data-open", "true")

    // Root Escape on Drawer closes cleanly.
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () =>
          page.getByTestId("palette-state").element().getAttribute("data-open"),
        { timeout: 2000 },
      )
      .toBe("false")

    await view.unmount()
  })

  it("hides Shortcut/Footer on touch-only dialog/sheet and Drawer, and arbitrates Zone 2 scroll vs Drawer swipe & keyboard inset", async () => {
    // 1. Sheet with hover capability (e.g. desktop / iPad + Magic Keyboard) -> Shortcut & Footer visible.
    await page.viewport(720, 800)
    const hoverView = await render(
      <ResponsiveProvider inputCapability="fine">
        <PaletteHarness defaultOpen includeLongList />
      </ResponsiveProvider>,
    )
    await nextFrames(3)

    const sheetDialog = page.getByRole("dialog", { name: "Command Palette" })
    await expect.element(sheetDialog).toHaveAttribute("data-surface", "sheet")
    expect(
      getComputedStyle(page.getByTestId("palette-shortcut").element()).display,
    ).not.toBe("none")
    expect(
      getComputedStyle(page.getByTestId("palette-footer").element()).display,
    ).not.toBe("none")

    // 2. Dialog with hover capability -> Shortcut & Footer visible.
    await page.viewport(1200, 800)
    await expect.element(sheetDialog).toHaveAttribute("data-surface", "dialog")
    expect(
      getComputedStyle(page.getByTestId("palette-shortcut").element()).display,
    ).not.toBe("none")
    expect(
      getComputedStyle(page.getByTestId("palette-footer").element()).display,
    ).not.toBe("none")

    // 3. Sheet under pure touch emulation (`any-hover: none`) -> Shortcut & Footer hidden via CSS.
    await emulateCoarseTouch(720, 800, { settleFrames: 3 })

    expect(window.matchMedia("(any-hover: none)").matches).toBe(true)
    expect(
      getComputedStyle(page.getByTestId("palette-shortcut").element()).display,
    ).toBe("none")
    expect(
      getComputedStyle(page.getByTestId("palette-footer").element()).display,
    ).toBe("none")

    // SPEC-7 / #146: when ResponsiveCommandFooter is mounted but hidden under touch-only Sheet
    // (`any-hover: none`), ResponsivePickerFrame owns bottom safe-area inset cleanly regardless of footer display.
    await emulateSafeAreaInsets({ bottom: 34 })
    const touchSheetFrameEl = document.querySelector<HTMLElement>(
      "[data-responsive-picker-frame]",
    )!
    const touchSheetListEl = page
      .getByTestId("palette-list")
      .element() as HTMLElement
    expect(
      Number.parseFloat(getComputedStyle(touchSheetFrameEl).paddingBottom),
    ).toBe(34)
    expect(
      Number.parseFloat(getComputedStyle(touchSheetListEl).paddingBottom),
    ).toBe(8)
    await emulateSafeAreaInsets({ bottom: 0 })

    await hoverView.unmount()

    // Consumer className="p-4" on ResponsiveCommandList preserves 16px padding alongside 34px frame safe-area on touch Sheet with hidden footer
    const paddedSheetView = await render(
      <PaletteHarness defaultOpen listClassName="p-4" />,
    )
    await nextFrames(4)
    await emulateSafeAreaInsets({ bottom: 34 })
    expect(
      Number.parseFloat(
        getComputedStyle(
          document.querySelector("[data-responsive-picker-frame]")!,
        ).paddingBottom,
      ),
    ).toBe(34)
    expect(
      Number.parseFloat(
        getComputedStyle(page.getByTestId("palette-list").element())
          .paddingBottom,
      ),
    ).toBe(16)
    await emulateSafeAreaInsets({ bottom: 0 })
    await paddedSheetView.unmount()
    await resetEmulation()

    // 4. Drawer: Shortcut & Footer return null; Zone 2 scrolls with overscroll-contain and frame owns --drawer-keyboard-inset without blocking Drawer swipe!
    await page.viewport(390, 700)

    const drawerView = await render(
      <PaletteHarness defaultOpen includeLongList />,
    )
    await nextFrames(4)

    expect(
      document.querySelector('[data-slot="responsive-command-shortcut"]'),
    ).toBeNull()
    expect(
      document.querySelector('[data-slot="responsive-command-footer"]'),
    ).toBeNull()

    const listEl = page.getByTestId("palette-list").element() as HTMLElement
    const inputEl = page.getByTestId("palette-input").element() as HTMLElement
    const drawerViewport = document.querySelector(
      '[data-slot="drawer-viewport"]',
    ) as HTMLElement

    const listStyle = getComputedStyle(listEl)
    expect(listStyle.overflowY).toBe("auto")
    expect(listStyle.overscrollBehaviorY).toBe("contain")
    expect(listStyle.touchAction).toBe("auto")
    expect(listEl.scrollHeight).toBeGreaterThan(listEl.clientHeight)

    // Verify single --drawer-keyboard-inset clearance on ResponsivePickerFrame (zero double-padding on outer shell; list retains its p-1 pb-2 adapted design padding).
    drawerViewport.style.setProperty("--drawer-keyboard-inset", "180px")
    const dialogInnerEl = document.querySelector(
      '[data-slot="responsive-dialog-inner"]',
    ) as HTMLElement
    const pickerFrameEl = document.querySelector(
      "[data-responsive-picker-frame]",
    ) as HTMLElement
    expect(dialogInnerEl).not.toBeNull()
    expect(pickerFrameEl).not.toBeNull()
    expect(
      Number.parseFloat(getComputedStyle(dialogInnerEl).paddingBottom),
    ).toBe(0)
    expect(
      Number.parseFloat(getComputedStyle(pickerFrameEl).paddingBottom),
    ).toBeCloseTo(180, 1)
    expect(Number.parseFloat(getComputedStyle(listEl).paddingBottom)).toBe(8)
    drawerViewport.style.removeProperty("--drawer-keyboard-inset")

    // Zone 2 scrolls cleanly.
    listEl.scrollTop = 140
    expect(listEl.scrollTop).toBeGreaterThan(0)
    listEl.scrollTop = 0

    // Swipe starting on Zone 1 input (`data-base-ui-swipe-ignore`) does NOT dismiss Drawer.
    // eslint-disable-next-line no-restricted-syntax -- intentional fixed-distance non-dismissal drag on swipe-ignored input
    await dispatchTouchDrag(inputEl, 0, 260, {
      enableTouch: true,
      maxStartYOffset: 48,
      settleFrames: 0,
    })
    await nextFrames(6)
    await expect
      .element(page.getByTestId("palette-state"))
      .toHaveAttribute("data-open", "true")

    // Swipe starting on Zone 2 list at scrollTop=0 DOES dismiss Drawer.
    await dispatchVerticalSwipeDismiss(listEl)
    await expect
      .poll(
        () =>
          page.getByTestId("palette-state").element().getAttribute("data-open"),
        { timeout: 2000 },
      )
      .toBe("false")

    await drawerView.unmount()
  })

  it("renders runnable ResponsiveCommandDialogDemo across desktop, tablet, and phone with sub-page selection and zero axe violations", async () => {
    await page.viewport(1200, 800)
    const view = await render(
      <main className="p-4">
        <ResponsiveCommandDialogDemo />
      </main>,
    )

    // Trigger renders and passes axe-core.
    expect((await runAxe(document.body)).violations).toEqual([])

    // Open 3-way Command Palette on Desktop Dialog.
    await page.getByRole("button", { name: /Open Command Palette/i }).click()
    const dialog = page.getByRole("dialog", { name: "Command Palette" })
    await expect.element(dialog).toHaveAttribute("data-surface", "dialog")
    expect((await runAxe(document.body)).violations).toEqual([])

    // Navigate into Theme sub-page on Tablet Sheet.
    await page.viewport(720, 800)
    await expect.element(dialog).toHaveAttribute("data-surface", "sheet")
    await page.getByText("Change Theme").click()
    await expect.element(page.getByText("Dark")).toBeVisible()
    expect((await runAxe(document.body)).violations).toEqual([])

    // Resize to Phone Drawer and execute sub-page command -> closes and updates status.
    await page.viewport(390, 844)
    await expect.element(dialog).toHaveAttribute("data-surface", "drawer")
    expect((await runAxe(document.body)).violations).toEqual([])

    await page.getByText("Dark").click()
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(page.getByText("Theme: Dark")).toBeVisible()

    // Controlled Pages dialog (shortcut={false}, description={null}, actionsRef close)
    await page.viewport(1200, 800)
    await page.getByRole("button", { name: /Controlled Pages/i }).click()
    await expect.element(dialog).toBeVisible()
    expect((await runAxe(document.body)).violations).toEqual([])
    await page.getByText("Close via actionsRef").click()
    await expect.element(dialog).not.toBeInTheDocument()
    await expect.element(page.getByText("Closed via actionsRef")).toBeVisible()

    await view.unmount()
  })

  it("propagates programmatic search resets to controlled onValueChange across sub-page navigation and dialog close (SPEC-6)", async () => {
    await page.viewport(1200, 800)
    const changes: string[] = []

    function ControlledSearchDialogHarness() {
      const [open, setOpen] = useState(true)
      const [query, setQuery] = useState("")

      return (
        <main className="p-4">
          <ResponsiveCommandDialog
            open={open}
            onOpenChange={setOpen}
            value={query}
            onValueChange={(next) => {
              changes.push(next)
              setQuery(next)
            }}
            responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
          >
            <ResponsiveCommandTrigger
              render={<Button variant="outline" data-testid="ctrl-open-btn" />}
            >
              Open
            </ResponsiveCommandTrigger>
            <ResponsiveCommandDialogContent>
              <ResponsiveCommandInput
                data-testid="ctrl-dialog-input"
                placeholder="Search..."
              />
              <ResponsiveCommandBreadcrumb />
              <ResponsiveCommandList>
                <ResponsiveCommandPage>
                  <ResponsiveCommandPageTrigger
                    data-testid="ctrl-dialog-trigger-theme"
                    page="theme"
                    pageLabel="Theme"
                    value="change theme"
                  >
                    Change Theme
                  </ResponsiveCommandPageTrigger>
                </ResponsiveCommandPage>
                <ResponsiveCommandPage page="theme">
                  <ResponsiveCommandItem
                    data-testid="ctrl-dialog-item-dark"
                    value="dark"
                  >
                    Dark
                  </ResponsiveCommandItem>
                </ResponsiveCommandPage>
              </ResponsiveCommandList>
            </ResponsiveCommandDialogContent>
          </ResponsiveCommandDialog>
          <output data-testid="ctrl-dialog-query">{query}</output>
        </main>
      )
    }

    const view = await render(<ControlledSearchDialogHarness />)
    const input = page.getByTestId("ctrl-dialog-input")
    await expect.element(input).toBeVisible()

    // 1. PageTrigger resets controlled search to "".
    await userEvent.click(input)
    await userEvent.type(input, "theme")
    await expect.element(input).toHaveValue("theme")
    await page.getByTestId("ctrl-dialog-trigger-theme").click()
    await expect
      .element(page.getByTestId("ctrl-dialog-item-dark"))
      .toBeVisible()
    await expect.element(input).toHaveValue("")
    await expect
      .element(page.getByTestId("ctrl-dialog-query"))
      .toHaveTextContent("")
    expect(changes.at(-1)).toBe("")

    // 2. Escape on sub-page pops and resets controlled search to "".
    await userEvent.type(input, "da")
    await expect.element(input).toHaveValue("da")
    await userEvent.keyboard("{Escape}")
    await expect
      .element(page.getByTestId("ctrl-dialog-trigger-theme"))
      .toBeVisible()
    await expect.element(input).toHaveValue("")
    expect(changes.at(-1)).toBe("")

    // 3. Re-enter sub-page, type query, click Breadcrumb Back -> resets controlled search.
    await page.getByTestId("ctrl-dialog-trigger-theme").click()
    await expect
      .element(page.getByTestId("ctrl-dialog-item-dark"))
      .toBeVisible()
    await userEvent.type(input, "da")
    await expect.element(input).toHaveValue("da")
    await userEvent.click(
      document.querySelector(
        '[data-slot="responsive-command-breadcrumb-back"]',
      ) as HTMLElement,
    )
    await expect
      .element(page.getByTestId("ctrl-dialog-trigger-theme"))
      .toBeVisible()
    await expect.element(input).toHaveValue("")
    expect(changes.at(-1)).toBe("")

    // 4. Type query at root, then Escape to close dialog -> controlled search resets to "".
    await userEvent.type(input, "ch")
    await expect.element(input).toHaveValue("ch")
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[role="dialog"]'))
      .toBeNull()
    await expect
      .element(page.getByTestId("ctrl-dialog-query"))
      .toHaveTextContent("")
    expect(changes.at(-1)).toBe("")

    await view.unmount()
  })

  it("opens via non-Latin mod+k layouts, resets pages/search on external controlled close, and composes host Breadcrumb with >=44px touch targets and zero axe violations", async () => {
    await page.viewport(1200, 800)
    const isMac = /mac|iphone|ipad|ipod/i.test(navigator.platform)
    const modInit = isMac ? { metaKey: true } : { ctrlKey: true }

    const pagesCalls: Array<{
      readonly tag: string
      readonly pages: readonly string[]
    }> = []
    const valueCalls: Array<{
      readonly tag: string
      readonly value: string
    }> = []

    function ExternalCloseAndShortcutHarness() {
      const [open, setOpen] = useState(false)
      const [callbackTag, setCallbackTag] = useState("v1")
      const [resetDefault, setResetDefault] = useState("")

      return (
        <main data-testid="ext-state" data-open={String(open)} className="p-4">
          <button
            type="button"
            data-testid="ext-force-close"
            onClick={() => setOpen(false)}
          >
            Force close externally
          </button>
          <button
            type="button"
            data-testid="ext-bump-callbacks"
            onClick={() => {
              setCallbackTag("v2")
              setResetDefault("theme")
            }}
          >
            Bump callbacks
          </button>
          <ResponsiveCommandDialog
            open={open}
            onOpenChange={setOpen}
            shortcut="mod+k"
            defaultValue={resetDefault}
            onPagesChange={(nextPages) => {
              pagesCalls.push({ tag: callbackTag, pages: nextPages })
            }}
            onValueChange={(nextValue) => {
              valueCalls.push({ tag: callbackTag, value: nextValue })
            }}
            responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
          >
            <ResponsiveCommandTrigger
              render={<Button variant="outline" data-testid="ext-trigger" />}
            >
              Open External Harness
            </ResponsiveCommandTrigger>
            <ResponsiveCommandDialogContent>
              <ResponsiveCommandInput
                data-testid="ext-input"
                placeholder="Search..."
              />
              <ResponsiveCommandBreadcrumb data-testid="ext-breadcrumb" />
              <ResponsiveCommandList>
                <ResponsiveCommandPage>
                  <ResponsiveCommandGroup heading="Root">
                    <ResponsiveCommandPageTrigger
                      data-testid="ext-trigger-theme"
                      page="theme"
                      pageLabel="Theme"
                      value="change theme"
                    >
                      Change Theme
                    </ResponsiveCommandPageTrigger>
                  </ResponsiveCommandGroup>
                </ResponsiveCommandPage>
                <ResponsiveCommandPage page="theme">
                  <ResponsiveCommandGroup heading="Theme">
                    <ResponsiveCommandPageTrigger
                      data-testid="ext-trigger-accent"
                      page="accent"
                      pageLabel="Accent"
                      value="accent color"
                    >
                      Accent Color
                    </ResponsiveCommandPageTrigger>
                  </ResponsiveCommandGroup>
                </ResponsiveCommandPage>
                <ResponsiveCommandPage page="accent">
                  <ResponsiveCommandGroup heading="Accent">
                    <ResponsiveCommandItem
                      data-testid="ext-item-slate"
                      value="slate"
                    >
                      Slate
                    </ResponsiveCommandItem>
                  </ResponsiveCommandGroup>
                </ResponsiveCommandPage>
              </ResponsiveCommandList>
            </ResponsiveCommandDialogContent>
          </ResponsiveCommandDialog>
        </main>
      )
    }

    const view = await render(<ExternalCloseAndShortcutHarness />)

    // 1. Non-Latin mod+k layouts (Russian "л", Greek "κ", Arabic "ن" on KeyK) toggle the palette.
    for (const nonLatinKey of ["л", "κ", "ن"]) {
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: nonLatinKey,
          code: "KeyK",
          bubbles: true,
          cancelable: true,
          ...modInit,
        }),
      )
      await expect
        .element(page.getByTestId("ext-state"))
        .toHaveAttribute("data-open", "true")
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: nonLatinKey,
          code: "KeyK",
          bubbles: true,
          cancelable: true,
          ...modInit,
        }),
      )
      await expect
        .element(page.getByTestId("ext-state"))
        .toHaveAttribute("data-open", "false")
    }

    // 2. Navigate two levels deep, verify host Breadcrumb list/separator/item/page DOM & >=44px targets & zero axe violations.
    await page.viewport(390, 844)
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "л",
        code: "KeyK",
        bubbles: true,
        cancelable: true,
        ...modInit,
      }),
    )
    await expect.element(page.getByTestId("ext-trigger-theme")).toBeVisible()
    await page.getByTestId("ext-trigger-theme").click()
    await expect.element(page.getByTestId("ext-trigger-accent")).toBeVisible()
    await page.getByTestId("ext-trigger-accent").click()
    await expect.element(page.getByTestId("ext-item-slate")).toBeVisible()

    const breadcrumbNav = document.querySelector(
      '[data-slot="responsive-command-breadcrumb"]',
    ) as HTMLElement
    expect(breadcrumbNav).not.toBeNull()
    const breadcrumbList = breadcrumbNav.querySelector(
      'ol[data-slot="breadcrumb-list"]',
    ) as HTMLOListElement
    expect(breadcrumbList).not.toBeNull()
    const directChildren = Array.from(breadcrumbList.children)
    expect(directChildren.map((el) => el.getAttribute("data-slot"))).toEqual([
      "breadcrumb-separator",
      "breadcrumb-item",
      "breadcrumb-separator",
      "breadcrumb-item",
    ])

    const currentPage = breadcrumbNav.querySelector(
      '[data-slot="responsive-command-breadcrumb-current"]',
    ) as HTMLElement
    expect(currentPage.getAttribute("role")).toBe("link")
    expect(currentPage.getAttribute("aria-disabled")).toBe("true")
    expect(currentPage.getAttribute("aria-current")).toBe("page")

    const backBtn = breadcrumbNav.querySelector(
      '[data-slot="responsive-command-breadcrumb-back"]',
    ) as HTMLElement
    const segmentBtn = breadcrumbNav.querySelector(
      '[data-slot="responsive-command-breadcrumb-segment"]',
    ) as HTMLElement
    expect(backBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect(segmentBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    expect((await runAxe(document.body)).violations).toEqual([])

    // 3. Type query, bump callbacks/defaultValue while open, then close externally -> resets uncontrolled state and invokes latest callbacks.
    const input = page.getByTestId("ext-input")
    await userEvent.click(input)
    await userEvent.type(input, "sl")
    await expect.element(input).toHaveValue("sl")

    const bumpBtn = page
      .getByTestId("ext-bump-callbacks")
      .element() as HTMLButtonElement
    bumpBtn.click()
    await nextFrames(2)

    const pagesBeforeClose = pagesCalls.length
    const valuesBeforeClose = valueCalls.length

    const forceCloseBtn = page
      .getByTestId("ext-force-close")
      .element() as HTMLButtonElement
    forceCloseBtn.click()

    await expect
      .element(page.getByTestId("ext-state"))
      .toHaveAttribute("data-open", "false")
    await expect.poll(() => pagesCalls.length).toBe(pagesBeforeClose + 1)
    await expect.poll(() => valueCalls.length).toBe(valuesBeforeClose + 1)
    expect(pagesCalls.at(-1)).toEqual({ tag: "v2", pages: [] })
    expect(valueCalls.at(-1)).toEqual({ tag: "v2", value: "theme" })

    // Reopening starts back at root with the reset defaultValue and no breadcrumb.
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "κ",
        code: "KeyK",
        bubbles: true,
        cancelable: true,
        ...modInit,
      }),
    )
    await expect.element(page.getByTestId("ext-trigger-theme")).toBeVisible()
    await expect.element(input).toHaveValue("theme")
    expect(
      document.querySelector('[data-slot="responsive-command-breadcrumb"]'),
    ).toBeNull()

    // Closing externally when already at root with defaultValue does not spuriously invoke callbacks.
    const pagesAtRoot = pagesCalls.length
    const valuesAtRoot = valueCalls.length
    forceCloseBtn.click()
    await expect
      .element(page.getByTestId("ext-state"))
      .toHaveAttribute("data-open", "false")
    await nextFrames(2)
    expect(pagesCalls.length).toBe(pagesAtRoot)
    expect(valueCalls.length).toBe(valuesAtRoot)

    await view.unmount()

    // 4. Controlled pages + controlled value also reset and notify callbacks on external controlled close.
    const controlledPagesReset: Array<readonly string[]> = []
    const controlledValueReset: string[] = []

    function ControlledExternalCloseHarness() {
      const [open, setOpen] = useState(true)
      const [pages, setPages] = useState<readonly string[]>(["theme"])
      const [query, setQuery] = useState("da")

      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="ctrl-ext-close"
            onClick={() => setOpen(false)}
          >
            External Close
          </button>
          <ResponsiveCommandDialog
            open={open}
            onOpenChange={setOpen}
            pages={pages}
            onPagesChange={(next) => {
              controlledPagesReset.push(next)
              setPages(next)
            }}
            value={query}
            onValueChange={(next) => {
              controlledValueReset.push(next)
              setQuery(next)
            }}
          >
            <ResponsiveCommandDialogContent>
              <ResponsiveCommandInput placeholder="Search..." />
              <ResponsiveCommandList>
                <ResponsiveCommandPage page="theme">
                  <ResponsiveCommandItem value="dark">
                    Dark
                  </ResponsiveCommandItem>
                </ResponsiveCommandPage>
              </ResponsiveCommandList>
            </ResponsiveCommandDialogContent>
          </ResponsiveCommandDialog>
          <output data-testid="ctrl-ext-pages">{pages.join(",")}</output>
          <output data-testid="ctrl-ext-query">{query}</output>
        </main>
      )
    }

    const controlledView = await render(<ControlledExternalCloseHarness />)
    await expect.element(page.getByText("Dark")).toBeVisible()
    const ctrlCloseBtn = page
      .getByTestId("ctrl-ext-close")
      .element() as HTMLButtonElement
    ctrlCloseBtn.click()

    await expect
      .element(page.getByTestId("ctrl-ext-pages"))
      .toHaveTextContent("")
    await expect
      .element(page.getByTestId("ctrl-ext-query"))
      .toHaveTextContent("")
    expect(controlledPagesReset).toEqual([[]])
    expect(controlledValueReset).toEqual([""])

    await controlledView.unmount()
  })

  it("eliminates ResponsiveCommandSeparator horizontal bleed and gives adapted Drawer/Sheet input focus-ring clearance and list bottom padding", async () => {
    const surfaceCases = [
      { width: 1200, height: 800, surface: "dialog", adapted: false },
      { width: 720, height: 800, surface: "sheet", adapted: true },
      { width: 390, height: 844, surface: "drawer", adapted: true },
    ] as const

    for (const { width, height, surface, adapted } of surfaceCases) {
      await page.viewport(width, height)
      const view = await render(
        <PaletteHarness
          defaultOpen
          includeLongList
          drawerProps={{ showSwipeHandle: true }}
        />,
      )
      await expect
        .poll(() =>
          document
            .querySelector('[role="dialog"]')
            ?.getAttribute("data-surface"),
        )
        .toBe(surface)
      await nextFrames(4)

      const listEl = page.getByTestId("palette-list").element() as HTMLElement
      expect(
        listEl.scrollWidth,
        `${surface}: ResponsiveCommandList should have 0px horizontal bleed`,
      ).toBeLessThanOrEqual(listEl.clientWidth)

      if (adapted) {
        const inputEl = page
          .getByTestId("palette-input")
          .element() as HTMLInputElement
        const inputGroupEl = inputEl.closest<HTMLElement>(
          '[data-slot="input-group"]',
        )!
        expect(inputGroupEl).not.toBeNull()
        inputEl.focus()
        await nextFrames(2)

        // p-2 pb-1 gives 8px top/left/right clearance (>= 6px comfortable focus-ring room) and 4px gap to the list below
        expectFocusRingUnclipped(inputGroupEl, 6)
        const groupRect = inputGroupEl.getBoundingClientRect()
        const listRect = listEl.getBoundingClientRect()
        expect(listRect.top - groupRect.bottom).toBeGreaterThanOrEqual(4)

        // Adapted list retains pb-2 (8px) bottom design padding cleanly above ResponsivePickerFrame inset
        expect(
          Number.parseFloat(getComputedStyle(listEl).paddingBottom),
        ).toBeGreaterThanOrEqual(8)
      }

      await view.unmount()
    }
  })

  it("preserves pages and search on ignored controlled close, resets once on real close, and keeps declined controlled pages aligned", async () => {
    const pagesResetCalls: (readonly string[])[] = []
    const searchResetCalls: string[] = []

    function ControlledIgnoreCloseHarness() {
      const [open, setOpen] = useState(true)
      const [ignoreClose, setIgnoreClose] = useState(true)
      const [rejectPagesReset, setRejectPagesReset] = useState(false)
      const [pages, setPages] = useState<readonly string[]>(["theme"])

      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="allow-ctrl-close"
            onClick={() => setIgnoreClose(false)}
          >
            Allow Close
          </button>
          <button
            type="button"
            data-testid="force-ctrl-close"
            onClick={() => setOpen(false)}
          >
            Force Close
          </button>
          <button
            type="button"
            data-testid="reopen-ctrl"
            onClick={() => setOpen(true)}
          >
            Reopen
          </button>
          <button
            type="button"
            data-testid="toggle-reject-pages"
            onClick={() => setRejectPagesReset((v) => !v)}
          >
            Toggle Reject Pages
          </button>
          <ResponsiveCommandDialog
            open={open}
            onOpenChange={(nextOpen) => {
              if (!nextOpen && ignoreClose) {
                return
              }
              setOpen(nextOpen)
            }}
            pages={pages}
            onPagesChange={(next) => {
              pagesResetCalls.push(next)
              if (rejectPagesReset) {
                return
              }
              setPages(next)
            }}
            onValueChange={(val) => {
              searchResetCalls.push(val)
            }}
            shortcut="mod+k"
          >
            <ResponsiveCommandDialogContent>
              <ResponsiveCommandInput
                data-testid="ctrl-ignore-input"
                placeholder="Search..."
              />
              <ResponsiveCommandBreadcrumb />
              <ResponsiveCommandList>
                <ResponsiveCommandPage>
                  <ResponsiveCommandItem value="root-item">
                    Root Item
                  </ResponsiveCommandItem>
                </ResponsiveCommandPage>
                <ResponsiveCommandPage page="theme">
                  <ResponsiveCommandItem value="dark">
                    Dark
                  </ResponsiveCommandItem>
                </ResponsiveCommandPage>
              </ResponsiveCommandList>
            </ResponsiveCommandDialogContent>
          </ResponsiveCommandDialog>
          <output data-testid="ctrl-ignore-pages">{pages.join(",")}</output>
        </main>
      )
    }

    const view = await render(<ControlledIgnoreCloseHarness />)
    await expect.element(page.getByText("Dark")).toBeVisible()

    const input = page
      .getByTestId("ctrl-ignore-input")
      .element() as HTMLInputElement
    await userEvent.type(input, "dar")
    await expect
      .element(page.getByTestId("ctrl-ignore-input"))
      .toHaveValue("dar")

    // 1. Ignored controlled close via mod+k while open={true} MUST preserve both pages and search
    pagesResetCalls.length = 0
    searchResetCalls.length = 0
    dispatchModK()
    await nextFrames(3)
    await expect.element(page.getByText("Dark")).toBeVisible()
    await expect
      .element(page.getByTestId("ctrl-ignore-input"))
      .toHaveValue("dar")
    expect(pagesResetCalls).toEqual([])
    expect(searchResetCalls).toEqual([])

    // 2. Subsequent external close (open: true -> false) MUST still reset once cleanly (no sticky latch!)
    const forceCloseBtn = page
      .getByTestId("force-ctrl-close")
      .element() as HTMLButtonElement
    forceCloseBtn.click()
    await expect
      .poll(() => document.querySelector('[role="dialog"]'))
      .toBeNull()
    expect(pagesResetCalls).toEqual([[]])
    expect(searchResetCalls).toEqual([""])

    await view.unmount()

    // 3. Controlled pages rejecting onPagesChange([]) keeps pagesRef aligned so non-root Escape pops instead of closing
    const escapeCalls: (readonly string[])[] = []
    function DeclinedPagesHarness() {
      const [open, setOpen] = useState(true)
      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="declined-close"
            onClick={() => setOpen(false)}
          >
            Close
          </button>
          <button
            type="button"
            data-testid="declined-open"
            onClick={() => setOpen(true)}
          >
            Open
          </button>
          <ResponsiveCommandDialog
            open={open}
            onOpenChange={setOpen}
            pages={["theme"]}
            onPagesChange={(next) => {
              escapeCalls.push(next)
              // Decline reset to []
            }}
          >
            <ResponsiveCommandDialogContent>
              <ResponsiveCommandInput placeholder="Search..." />
              <ResponsiveCommandList>
                <ResponsiveCommandPage page="theme">
                  <ResponsiveCommandItem value="dark">
                    Dark
                  </ResponsiveCommandItem>
                </ResponsiveCommandPage>
              </ResponsiveCommandList>
            </ResponsiveCommandDialogContent>
          </ResponsiveCommandDialog>
        </main>
      )
    }

    const declinedView = await render(<DeclinedPagesHarness />)
    await expect.element(page.getByText("Dark")).toBeVisible()

    // Close externally -> triggers resetPages() -> onPagesChange([]) declined by parent
    ;(page.getByTestId("declined-close").element() as HTMLButtonElement).click()
    await expect
      .poll(() => document.querySelector('[role="dialog"]'))
      .toBeNull()
    expect(escapeCalls).toEqual([[]])

    // Reopen -> pages is still ["theme"]; Escape must pop via details.cancel() and keep dialog OPEN!
    ;(page.getByTestId("declined-open").element() as HTMLButtonElement).click()
    await expect.element(page.getByText("Dark")).toBeVisible()
    escapeCalls.length = 0
    await userEvent.keyboard("{Escape}")
    await nextFrames(3)
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    expect(escapeCalls).toEqual([[]])

    await declinedView.unmount()
  })

  it("coordinates detached handle with global shortcut, close reset, controlled open, and payload render-function children", async () => {
    function DetachedHandleHarness({
      controlled = false,
    }: {
      controlled?: boolean
    }) {
      const [handle] = useState(() =>
        createResponsiveOverlayHandle<{ label: string }>(),
      )
      const [open, setOpen] = useState(false)

      return (
        <main className="p-4">
          <ResponsiveCommandTrigger
            handle={handle}
            payload={{ label: "Row A" }}
            data-testid="detached-cmd-trigger"
            render={<Button variant="outline" />}
          >
            Open Detached
          </ResponsiveCommandTrigger>
          <ResponsiveCommandDialog
            handle={handle}
            open={controlled ? open : undefined}
            onOpenChange={controlled ? setOpen : undefined}
            shortcut="mod+k"
          >
            {({ payload }) => (
              <ResponsiveCommandDialogContent>
                <div data-testid="detached-payload">
                  {payload?.label ?? "Shortcut"}
                </div>
                <ResponsiveCommandInput
                  data-testid="detached-input"
                  placeholder="Search..."
                />
                <ResponsiveCommandList>
                  <ResponsiveCommandPage>
                    <ResponsiveCommandPageTrigger
                      data-testid="detached-push"
                      page="sub"
                    >
                      Go Sub
                    </ResponsiveCommandPageTrigger>
                  </ResponsiveCommandPage>
                  <ResponsiveCommandPage page="sub">
                    <ResponsiveCommandItem value="leaf">
                      Leaf Item
                    </ResponsiveCommandItem>
                  </ResponsiveCommandPage>
                </ResponsiveCommandList>
              </ResponsiveCommandDialogContent>
            )}
          </ResponsiveCommandDialog>
        </main>
      )
    }

    // 1. Standalone detached handle + payload render-fn + shortcut toggle + close reset
    const standaloneView = await render(<DetachedHandleHarness />)
    await userEvent.click(page.getByTestId("detached-cmd-trigger"))
    await expect
      .element(page.getByTestId("detached-payload"))
      .toHaveTextContent("Row A")
    await userEvent.click(page.getByTestId("detached-push"))
    await expect.element(page.getByText("Leaf Item")).toBeVisible()
    await userEvent.type(page.getByTestId("detached-input"), "le")

    // Toggle closed via mod+k -> closes & resets pages + search
    dispatchModK()
    await expect
      .poll(() => document.querySelector('[role="dialog"]'))
      .toBeNull()

    // Toggle open via mod+k -> lands on root page with empty search
    dispatchModK()
    await expect.element(page.getByTestId("detached-push")).toBeVisible()
    await expect.element(page.getByTestId("detached-input")).toHaveValue("")
    await standaloneView.unmount()

    // 2. Detached handle paired with controlled open
    const controlledView = await render(<DetachedHandleHarness controlled />)
    dispatchModK()
    await expect.element(page.getByTestId("detached-push")).toBeVisible()
    await userEvent.click(page.getByTestId("detached-push"))
    await expect.element(page.getByText("Leaf Item")).toBeVisible()
    dispatchModK()
    await expect
      .poll(() => document.querySelector('[role="dialog"]'))
      .toBeNull()
    dispatchModK()
    await expect.element(page.getByTestId("detached-push")).toBeVisible()
    await controlledView.unmount()
  })

  it("isolates dialog shell from keystrokes, defers close reset past exit, and supports startTransition controlled pages", async () => {
    await page.viewport(390, 844)
    let shellRenders = 0
    const completeCalls: boolean[] = []

    function DeferredCloseAndIsolationHarness() {
      const [open, setOpen] = useState(true)
      const renderDialogShell = useCallback(
        (props: React.ComponentProps<"div">) => {
          shellRenders += 1
          return <div {...props} />
        },
        [],
      )
      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="iso-close"
            onClick={() => setOpen(false)}
          >
            Close
          </button>
          <button
            type="button"
            data-testid="iso-open"
            onClick={() => setOpen(true)}
          >
            Open
          </button>
          <ResponsiveCommandDialog
            open={open}
            onOpenChange={setOpen}
            onOpenChangeComplete={(next) => {
              completeCalls.push(next)
            }}
            responsive={{ base: "drawer" }}
          >
            <ResponsiveCommandDialogContent render={renderDialogShell}>
              <ResponsiveCommandInput
                data-testid="iso-input"
                placeholder="Search…"
              />
              <ResponsiveCommandBreadcrumb data-testid="iso-breadcrumb" />
              <ResponsiveCommandList>
                <ResponsiveCommandPage>
                  <ResponsiveCommandItem
                    data-testid="iso-root-item"
                    value="root-alpha"
                  >
                    Root Alpha
                  </ResponsiveCommandItem>
                  <ResponsiveCommandPageTrigger
                    data-testid="iso-push-theme"
                    page="theme"
                    pageLabel="Theme"
                    value="theme"
                  >
                    Theme
                  </ResponsiveCommandPageTrigger>
                </ResponsiveCommandPage>
                <ResponsiveCommandPage page="theme">
                  <ResponsiveCommandItem
                    data-testid="iso-theme-dark"
                    value="dark"
                  >
                    Dark
                  </ResponsiveCommandItem>
                </ResponsiveCommandPage>
              </ResponsiveCommandList>
            </ResponsiveCommandDialogContent>
          </ResponsiveCommandDialog>
        </main>
      )
    }

    const view = await render(<DeferredCloseAndIsolationHarness />)
    await expect.element(page.getByTestId("iso-input")).toBeVisible()
    await expect
      .poll(() => completeCalls.includes(true), { timeout: 2000 })
      .toBe(true)

    // 1. Typing keystrokes must NOT re-render the dialog content shell.
    const input = page.getByTestId("iso-input")
    await userEvent.click(input)
    await userEvent.type(input, "th")
    await nextFrames(3)
    const rendersBeforeTyping = shellRenders
    await userEvent.type(input, "eme")
    await nextFrames(2)
    expect(shellRenders).toBe(rendersBeforeTyping)

    // 2. Navigate to sub-page, type search, then trigger close -> sub-page & search stay intact mid-exit and reset on onOpenChangeComplete(false).
    await page.getByTestId("iso-push-theme").click()
    await expect.element(page.getByTestId("iso-theme-dark")).toBeVisible()
    await userEvent.type(input, "da")
    await expect.element(input).toHaveValue("da")

    ;(page.getByTestId("iso-close").element() as HTMLButtonElement).click()
    await nextFrames(1)
    // Mid-exit (Drawer duration-450): sub-page item and query must NOT snap back to root yet!
    expect(
      document.querySelector('[data-testid="iso-theme-dark"]'),
    ).not.toBeNull()
    expect(
      (
        document.querySelector(
          '[data-testid="iso-input"]',
        ) as HTMLInputElement | null
      )?.value,
    ).toBe("da")

    await expect
      .poll(() => completeCalls.includes(false), { timeout: 2000 })
      .toBe(true)

    // Reopen -> lands cleanly at root with empty search.
    ;(page.getByTestId("iso-open").element() as HTMLButtonElement).click()
    await expect.element(page.getByTestId("iso-root-item")).toBeVisible()
    await expect.element(page.getByTestId("iso-input")).toHaveValue("")
    await view.unmount()

    // 3. Controlled pages wrapped in React 19 startTransition completes search reset, scroll reset, label pruning, and refocus.
    await page.viewport(1200, 800)
    function TransitionPagesHarness() {
      const [pages, setPages] = useState<readonly string[]>([])
      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="shrink-pages-external"
            onClick={() => setPages([])}
          >
            Reset External
          </button>
          <ResponsiveCommandDialog
            defaultOpen
            responsive={{ base: "dialog" }}
            pages={pages}
            onPagesChange={(next) => {
              startTransition(() => {
                setPages(next)
              })
            }}
          >
            <ResponsiveCommandDialogContent>
              <ResponsiveCommandInput
                data-testid="tr-input"
                placeholder="Search…"
              />
              <ResponsiveCommandBreadcrumb data-testid="tr-breadcrumb" />
              <ResponsiveCommandList data-testid="tr-list">
                <ResponsiveCommandPage>
                  <ResponsiveCommandPageTrigger
                    data-testid="tr-push-theme"
                    page="theme"
                    pageLabel="Theme Label"
                    value="theme"
                  >
                    Theme
                  </ResponsiveCommandPageTrigger>
                  {LONG_ITEMS.map((item) => (
                    <ResponsiveCommandItem key={item} value={item}>
                      {item}
                    </ResponsiveCommandItem>
                  ))}
                </ResponsiveCommandPage>
                <ResponsiveCommandPage page="theme">
                  <ResponsiveCommandItem data-testid="tr-dark" value="dark">
                    Dark
                  </ResponsiveCommandItem>
                </ResponsiveCommandPage>
              </ResponsiveCommandList>
            </ResponsiveCommandDialogContent>
          </ResponsiveCommandDialog>
        </main>
      )
    }

    const trView = await render(<TransitionPagesHarness />)
    const trInput = page.getByTestId("tr-input")
    await expect.element(trInput).toBeVisible()
    const trList = page.getByTestId("tr-list").element() as HTMLElement
    trList.scrollTop = 160
    await userEvent.click(trInput)
    await userEvent.type(trInput, "theme")
    await page.getByTestId("tr-push-theme").click()

    await expect.element(page.getByTestId("tr-dark")).toBeVisible()
    await expect.element(trInput).toHaveValue("")
    expect(trList.scrollTop).toBe(0)
    expect(document.activeElement?.getAttribute("data-testid")).toBe("tr-input")
    expect(
      document.querySelector(
        '[data-slot="responsive-command-breadcrumb-current"]',
      )?.textContent,
    ).toBe("Theme Label")

    // External shrink to [] prunes breadcrumb/labels cleanly on render.
    ;(
      page.getByTestId("shrink-pages-external").element() as HTMLButtonElement
    ).click()
    await expect.element(page.getByTestId("tr-push-theme")).toBeVisible()
    expect(
      document.querySelector('[data-slot="responsive-command-breadcrumb"]'),
    ).toBeNull()
    await trView.unmount()
  })

  it("isolates RTL shortcuts as LTR, uses Unicode ellipsis, enforces 44px Drawer/Sheet rows & breadcrumbs, and caps top Drawer at 85dvh", async () => {
    // 1. RTL shortcut isolation + Unicode ellipsis default description on Dialog
    await page.viewport(1200, 800)
    const rtlView = await render(
      <div dir="rtl">
        <ResponsiveCommandDialog defaultOpen responsive={{ base: "dialog" }}>
          <ResponsiveCommandDialogContent>
            <ResponsiveCommandInput placeholder="Search…" />
            <ResponsiveCommandList>
              <ResponsiveCommandItem value="cal">
                <span>Calendar</span>
                <ResponsiveCommandShortcut data-testid="rtl-shortcut">
                  ⌘C
                </ResponsiveCommandShortcut>
              </ResponsiveCommandItem>
            </ResponsiveCommandList>
          </ResponsiveCommandDialogContent>
        </ResponsiveCommandDialog>
      </div>,
    )
    await nextFrames(3)

    const shortcutEl = page.getByTestId("rtl-shortcut").element() as HTMLElement
    expect(shortcutEl.getAttribute("dir")).toBe("ltr")
    const shortcutStyle = getComputedStyle(shortcutEl)
    expect(shortcutStyle.direction).toBe("ltr")
    expect(shortcutStyle.unicodeBidi).toBe("isolate")

    const descEl = document.querySelector('[data-slot="dialog-description"]')
    expect(descEl?.textContent).toBe("Search for a command to run…")
    await rtlView.unmount()

    // 2. Sheet & Drawer (fine pointer): 44px item rows & >=44x44px breadcrumb controls
    for (const { width, surface } of [
      { width: 720, surface: "sheet" },
      { width: 390, surface: "drawer" },
    ] as const) {
      await page.viewport(width, 800)
      const targetView = await render(
        <ResponsiveCommandDialog
          defaultOpen
          defaultPages={["theme", "accent"]}
          responsive={{ base: "drawer", sm: "sheet", lg: "dialog" }}
        >
          <ResponsiveCommandDialogContent>
            <ResponsiveCommandInput placeholder="Search…" />
            <ResponsiveCommandBreadcrumb />
            <ResponsiveCommandList>
              <ResponsiveCommandPage page="accent">
                <ResponsiveCommandItem
                  data-testid={`target-item-${surface}`}
                  value="slate"
                >
                  Slate
                </ResponsiveCommandItem>
              </ResponsiveCommandPage>
            </ResponsiveCommandList>
          </ResponsiveCommandDialogContent>
        </ResponsiveCommandDialog>,
      )
      await nextFrames(4)

      const itemEl = page
        .getByTestId(`target-item-${surface}`)
        .element() as HTMLElement
      expect(itemEl.getAttribute("data-surface")).toBe(surface)
      expect(itemEl.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)

      const backBtn = document.querySelector<HTMLElement>(
        '[data-slot="responsive-command-breadcrumb-back"]',
      )!
      const segBtn = document.querySelector<HTMLElement>(
        '[data-slot="responsive-command-breadcrumb-segment"]',
      )!
      expect(backBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
      expect(backBtn.getBoundingClientRect().width).toBeGreaterThanOrEqual(44)
      expect(segBtn.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
      expect(segBtn.getBoundingClientRect().width).toBeGreaterThanOrEqual(44)

      await targetView.unmount()
    }

    // 3. Top-edge Drawer caps height at <= 85dvh even with a long list
    await page.viewport(390, 700)
    const topDrawerView = await render(
      <PaletteHarness
        defaultOpen
        includeLongList
        responsive={{ base: { surface: "drawer", edge: "top" } }}
      />,
    )
    await nextFrames(4)
    const popup = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )!
    expect(popup).not.toBeNull()
    expect(popup.getAttribute("data-edge")).toBe("top")
    expect(popup.getBoundingClientRect().height).toBeLessThanOrEqual(
      700 * 0.85 + 2,
    )
    await topDrawerView.unmount()
  })
})
