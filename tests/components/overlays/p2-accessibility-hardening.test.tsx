import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page } from "vitest/browser"

import { Button } from "@/components/ui/button"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  AdaptiveActionBar,
  AdaptiveActionBarAction,
  AdaptiveActionBarContent,
  AdaptiveActionBarDescription,
  AdaptiveActionBarTitle,
} from "@/components/ui/adaptive-action-bar"
import {
  AdaptiveDropdownMenu,
  AdaptiveDropdownMenuCheckboxItem,
  AdaptiveDropdownMenuContent,
  AdaptiveDropdownMenuItem,
  AdaptiveDropdownMenuRadioGroup,
  AdaptiveDropdownMenuRadioItem,
  AdaptiveDropdownMenuSub,
  AdaptiveDropdownMenuSubContent,
  AdaptiveDropdownMenuSubTrigger,
  AdaptiveDropdownMenuTrigger,
} from "@/components/ui/adaptive-dropdown-menu"
import { runPortalAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  emulateFineDesktop,
  emulateReducedMotion,
  emulateSafeAreaInsets,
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

describe("Residual P2 accessibility & layout hardening (#203)", () => {
  it("sizes DropdownMenu items to >= 44px on coarse pointer, keeps fine compact, and honors reduced motion", async () => {
    await emulateFineDesktop(1200, 800)

    const view = await render(
      <div className="p-8">
        <AdaptiveDropdownMenu defaultOpen responsive="md">
          <AdaptiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Menu
          </AdaptiveDropdownMenuTrigger>
          <AdaptiveDropdownMenuContent>
            <AdaptiveDropdownMenuItem>Edit</AdaptiveDropdownMenuItem>
            <AdaptiveDropdownMenuCheckboxItem defaultChecked>
              Pin item
            </AdaptiveDropdownMenuCheckboxItem>
            <AdaptiveDropdownMenuRadioGroup defaultValue="a">
              <AdaptiveDropdownMenuRadioItem value="a">
                Alpha
              </AdaptiveDropdownMenuRadioItem>
            </AdaptiveDropdownMenuRadioGroup>
            <AdaptiveDropdownMenuSub defaultOpen>
              <AdaptiveDropdownMenuSubTrigger>
                Share
              </AdaptiveDropdownMenuSubTrigger>
              <AdaptiveDropdownMenuSubContent>
                <AdaptiveDropdownMenuItem>Copy link</AdaptiveDropdownMenuItem>
              </AdaptiveDropdownMenuSubContent>
            </AdaptiveDropdownMenuSub>
          </AdaptiveDropdownMenuContent>
        </AdaptiveDropdownMenu>
      </div>,
    )

    await expect
      .element(page.getByRole("menuitem", { name: "Edit" }))
      .toBeVisible()

    // 1. Fine pointer: compact desktop item height (< 44px)
    const editItem = page
      .getByRole("menuitem", { name: "Edit" })
      .element() as HTMLElement
    const checkboxItem = page
      .getByRole("menuitemcheckbox", { name: "Pin item" })
      .element() as HTMLElement
    const radioItem = page
      .getByRole("menuitemradio", { name: "Alpha" })
      .element() as HTMLElement
    const subTrigger = page
      .getByRole("menuitem", { name: "Share" })
      .element() as HTMLElement

    expect(editItem.getBoundingClientRect().height).toBeLessThan(44)
    expect(checkboxItem.getBoundingClientRect().height).toBeLessThan(44)
    expect(radioItem.getBoundingClientRect().height).toBeLessThan(44)
    expect(subTrigger.getBoundingClientRect().height).toBeLessThan(44)

    // 2. Large coarse-pointer viewport (1200x800): pure-CSS pointer-coarse:min-h-11 expands all menu items to >= 44px
    if (supportsCdp()) {
      await emulateCoarseTouch(1200, 800)
      await expect
        .poll(() => editItem.getBoundingClientRect().height)
        .toBeGreaterThanOrEqual(44)
      await expect
        .poll(() => checkboxItem.getBoundingClientRect().height)
        .toBeGreaterThanOrEqual(44)
      await expect
        .poll(() => radioItem.getBoundingClientRect().height)
        .toBeGreaterThanOrEqual(44)
      await expect
        .poll(() => subTrigger.getBoundingClientRect().height)
        .toBeGreaterThanOrEqual(44)

      // 3. prefers-reduced-motion: reduce disables animations & transitions on Content and SubContent
      await emulateReducedMotion("reduce")
      const contentEl = document.querySelector<HTMLElement>(
        '[data-slot="dropdown-menu-content"]',
      )!
      const subContentEl = document.querySelector<HTMLElement>(
        '[data-slot="dropdown-menu-sub-content"]',
      )!
      expect(getComputedStyle(contentEl).animationName).toBe("none")
      expect(getComputedStyle(contentEl).transitionProperty).toBe("none")
      expect(getComputedStyle(subContentEl).animationName).toBe("none")
      expect(getComputedStyle(subContentEl).transitionProperty).toBe("none")
    }

    await view.unmount()
  })

  it("preserves lateral Drawer bottom safe-area inset and Sheet pe-12 clearance in LTR and RTL for ActionBar", async () => {
    // 1. Lateral Drawers (left & right): ResponsiveDrawerContentShell owns bottom safe-area inset
    if (supportsCdp()) {
      await page.viewport(390, 844)
      await emulateSafeAreaInsets({ bottom: 34 })

      for (const edge of ["left", "right"] as const) {
        const drawerView = await render(
          <AdaptiveActionBar open responsive={{ base: `drawer-${edge}` }}>
            <AdaptiveActionBarContent>
              <AdaptiveActionBarTitle>Actions</AdaptiveActionBarTitle>
              <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
            </AdaptiveActionBarContent>
          </AdaptiveActionBar>,
        )
        await nextFrames(4)
        const inner = document.querySelector<HTMLElement>(
          '[data-slot="adaptive-action-bar-inner"]',
        )!
        expect(
          parsePx(getComputedStyle(inner).paddingBottom),
        ).toBeGreaterThanOrEqual(34)
        await drawerView.unmount()
      }
      await resetEmulation()
    }

    // 2. Sheet pe-12 clearance (titled & title-less, modal & non-modal, LTR & dir="rtl")
    await page.viewport(1024, 768)
    for (const dir of ["ltr", "rtl"] as const) {
      document.documentElement.dir = dir
      for (const modal of [true, false] as const) {
        for (const titled of [false, true] as const) {
          const onLastAction = vi.fn()
          const view = await render(
            <AdaptiveActionBar
              defaultOpen
              modal={modal}
              responsive={{ base: "sheet-bottom" }}
              sheetSurface={sheetSurface}
            >
              <AdaptiveActionBarContent showCloseButton>
                {titled ? (
                  <>
                    <AdaptiveActionBarTitle>
                      {dir === "rtl"
                        ? "إجراءات التحديد المتعددة"
                        : "Bulk Selection Actions"}
                    </AdaptiveActionBarTitle>
                    <AdaptiveActionBarDescription>
                      {dir === "rtl"
                        ? "تعديل العناصر المحددة"
                        : "Modify selected rows"}
                    </AdaptiveActionBarDescription>
                  </>
                ) : null}
                <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
                <AdaptiveActionBarAction
                  className="ms-auto"
                  onClick={onLastAction}
                >
                  Delete
                </AdaptiveActionBarAction>
              </AdaptiveActionBarContent>
            </AdaptiveActionBar>,
          )

          await waitForSettledOpacity('[data-slot="sheet-content"]')
          const sheetEl = document.querySelector<HTMLElement>(
            '[data-slot="sheet-content"]',
          )!
          const closeBtn = sheetEl.querySelector<HTMLElement>(
            ':scope > [data-slot="sheet-close"]',
          )!
          const closeRect = closeBtn.getBoundingClientRect()

          if (titled) {
            const headerEl = sheetEl.querySelector<HTMLElement>(
              '[data-slot="sheet-header"]',
            )!
            const titleEl = sheetEl.querySelector<HTMLElement>(
              '[data-slot="sheet-title"]',
            )!
            const titleRect = titleEl.getBoundingClientRect()
            // Unmodified host SheetHeader vertical spacing preserved (gap-0.5 = 2px)
            expect(parsePx(getComputedStyle(headerEl).rowGap)).toBe(2)
            if (dir === "ltr") {
              expect(parsePx(getComputedStyle(headerEl).paddingRight)).toBe(48)
              expect(titleRect.right).toBeLessThanOrEqual(closeRect.left + 1)
            } else {
              expect(parsePx(getComputedStyle(headerEl).paddingLeft)).toBe(48)
              expect(titleRect.left).toBeGreaterThanOrEqual(closeRect.right - 1)
            }
          } else {
            const toolbarEl = sheetEl.querySelector<HTMLElement>(
              '[data-slot="adaptive-action-bar-toolbar"]',
            )!
            const lastBtn = page
              .getByRole("button", { name: "Delete" })
              .element() as HTMLElement
            const lastRect = lastBtn.getBoundingClientRect()
            if (dir === "ltr") {
              expect(parsePx(getComputedStyle(toolbarEl).paddingRight)).toBe(48)
              expect(lastRect.right).toBeLessThanOrEqual(closeRect.left + 1)
            } else {
              expect(parsePx(getComputedStyle(toolbarEl).paddingLeft)).toBe(48)
              expect(lastRect.left).toBeGreaterThanOrEqual(closeRect.right - 1)
            }
          }

          // Last toolbar action is clickable and not obscured by corner close button
          await page.getByRole("button", { name: "Delete" }).click()
          expect(onLastAction).toHaveBeenCalledTimes(1)
          expect((await runPortalAxe(document.body)).violations).toEqual([])

          // Corner close button dismisses Sheet
          await closeBtn.click()
          await expect.element(page.getByRole("dialog")).not.toBeInTheDocument()
          await view.unmount()
        }
      }
    }
  })
})
