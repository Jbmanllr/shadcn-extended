import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Button } from "@/components/ui/button"
import {
  ResponsiveActionBar,
  ResponsiveActionBarAction,
  ResponsiveActionBarContent,
  ResponsiveActionBarDescription,
  ResponsiveActionBarTitle,
} from "@/components/ui/responsive-action-bar"
import {
  ResponsiveBreadcrumb,
  ResponsiveBreadcrumbEllipsisTrigger,
  ResponsiveBreadcrumbItem,
  ResponsiveBreadcrumbItems,
  ResponsiveBreadcrumbList,
  ResponsiveBreadcrumbMenu,
  ResponsiveBreadcrumbMenuContent,
  ResponsiveBreadcrumbMenuItem,
} from "@/components/ui/responsive-breadcrumb"
import {
  ResponsiveDropdownMenu,
  ResponsiveDropdownMenuCheckboxItem,
  ResponsiveDropdownMenuContent,
  ResponsiveDropdownMenuItem,
  ResponsiveDropdownMenuRadioGroup,
  ResponsiveDropdownMenuRadioItem,
  ResponsiveDropdownMenuSub,
  ResponsiveDropdownMenuSubContent,
  ResponsiveDropdownMenuSubTrigger,
  ResponsiveDropdownMenuTrigger,
} from "@/components/ui/responsive-dropdown-menu"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { ResponsiveHoverCardDemo } from "../../../registry/base/examples/overlays/responsive-hover-card-demo"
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
        <ResponsiveDropdownMenu defaultOpen responsive="md">
          <ResponsiveDropdownMenuTrigger render={<Button variant="outline" />}>
            Menu
          </ResponsiveDropdownMenuTrigger>
          <ResponsiveDropdownMenuContent>
            <ResponsiveDropdownMenuItem>Edit</ResponsiveDropdownMenuItem>
            <ResponsiveDropdownMenuCheckboxItem defaultChecked>
              Pin item
            </ResponsiveDropdownMenuCheckboxItem>
            <ResponsiveDropdownMenuRadioGroup defaultValue="a">
              <ResponsiveDropdownMenuRadioItem value="a">
                Alpha
              </ResponsiveDropdownMenuRadioItem>
            </ResponsiveDropdownMenuRadioGroup>
            <ResponsiveDropdownMenuSub defaultOpen>
              <ResponsiveDropdownMenuSubTrigger>
                Share
              </ResponsiveDropdownMenuSubTrigger>
              <ResponsiveDropdownMenuSubContent>
                <ResponsiveDropdownMenuItem>
                  Copy link
                </ResponsiveDropdownMenuItem>
              </ResponsiveDropdownMenuSubContent>
            </ResponsiveDropdownMenuSub>
          </ResponsiveDropdownMenuContent>
        </ResponsiveDropdownMenu>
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
          <ResponsiveActionBar
            open
            responsive={{ base: { surface: "drawer", edge } }}
          >
            <ResponsiveActionBarContent>
              <ResponsiveActionBarTitle>Actions</ResponsiveActionBarTitle>
              <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
            </ResponsiveActionBarContent>
          </ResponsiveActionBar>,
        )
        await nextFrames(4)
        const inner = document.querySelector<HTMLElement>(
          '[data-slot="responsive-action-bar-inner"]',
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
            <ResponsiveActionBar
              defaultOpen
              modal={modal}
              responsive={{ base: { surface: "sheet", edge: "bottom" } }}
            >
              <ResponsiveActionBarContent showCloseButton>
                {titled ? (
                  <>
                    <ResponsiveActionBarTitle>
                      {dir === "rtl"
                        ? "إجراءات التحديد المتعددة"
                        : "Bulk Selection Actions"}
                    </ResponsiveActionBarTitle>
                    <ResponsiveActionBarDescription>
                      {dir === "rtl"
                        ? "تعديل العناصر المحددة"
                        : "Modify selected rows"}
                    </ResponsiveActionBarDescription>
                  </>
                ) : null}
                <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
                <ResponsiveActionBarAction
                  className="ms-auto"
                  onClick={onLastAction}
                >
                  Delete
                </ResponsiveActionBarAction>
              </ResponsiveActionBarContent>
            </ResponsiveActionBar>,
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
              '[data-slot="responsive-action-bar-toolbar"]',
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

  it("enforces BreadcrumbEllipsisTrigger WCAG 2.5.3 naming and omits onClick on disabled collapsed segments", async () => {
    await page.viewport(1024, 768)
    const onDisabledClick = vi.fn()
    const onEnabledClick = vi.fn()

    const view = await render(
      <main className="p-8">
        <span id="ext-crumb-heading">Hidden ancestors</span>
        <ResponsiveBreadcrumb aria-label="Ellipsis triggers">
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbMenu>
                <ResponsiveBreadcrumbEllipsisTrigger>
                  <span>More</span>
                </ResponsiveBreadcrumbEllipsisTrigger>
                <ResponsiveBreadcrumbMenuContent>
                  <ResponsiveBreadcrumbMenuItem>
                    Alpha
                  </ResponsiveBreadcrumbMenuItem>
                </ResponsiveBreadcrumbMenuContent>
              </ResponsiveBreadcrumbMenu>
            </ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbMenu>
                <ResponsiveBreadcrumbEllipsisTrigger />
                <ResponsiveBreadcrumbMenuContent>
                  <ResponsiveBreadcrumbMenuItem>
                    Beta
                  </ResponsiveBreadcrumbMenuItem>
                </ResponsiveBreadcrumbMenuContent>
              </ResponsiveBreadcrumbMenu>
            </ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbMenu>
                <ResponsiveBreadcrumbEllipsisTrigger aria-labelledby="ext-crumb-heading" />
                <ResponsiveBreadcrumbMenuContent>
                  <ResponsiveBreadcrumbMenuItem>
                    Gamma
                  </ResponsiveBreadcrumbMenuItem>
                </ResponsiveBreadcrumbMenuContent>
              </ResponsiveBreadcrumbMenu>
            </ResponsiveBreadcrumbItem>
            <ResponsiveBreadcrumbItem>
              <ResponsiveBreadcrumbMenu>
                <ResponsiveBreadcrumbEllipsisTrigger aria-label="Show path">
                  <span>Path</span>
                </ResponsiveBreadcrumbEllipsisTrigger>
                <ResponsiveBreadcrumbMenuContent>
                  <ResponsiveBreadcrumbMenuItem>
                    Delta
                  </ResponsiveBreadcrumbMenuItem>
                </ResponsiveBreadcrumbMenuContent>
              </ResponsiveBreadcrumbMenu>
            </ResponsiveBreadcrumbItem>
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>

        <ResponsiveBreadcrumb aria-label="Collapsed path breadcrumb">
          <ResponsiveBreadcrumbList>
            <ResponsiveBreadcrumbItems
              collapse={2}
              ellipsisLabel="Collapsed path"
              items={[
                { key: "home", label: "Home", href: "#home" },
                {
                  key: "locked",
                  label: "Locked Segment",
                  disabled: true,
                  onClick: onDisabledClick,
                },
                {
                  key: "active",
                  label: "Active Segment",
                  onClick: onEnabledClick,
                },
                { key: "current", label: "Current Page" },
              ]}
            />
          </ResponsiveBreadcrumbList>
        </ResponsiveBreadcrumb>
      </main>,
    )

    // Nested JSX text uses visible text ("More") without conflicting default aria-label
    const nestedBtn = page.getByRole("button", { name: "More" })
    await expect.element(nestedBtn).toBeVisible()
    expect(nestedBtn.element().getAttribute("aria-label")).toBeNull()

    // Implicit icon-only uses default aria-label
    await expect
      .element(page.getByRole("button", { name: "Toggle breadcrumb menu" }))
      .toBeVisible()

    // aria-labelledby resolves accessible name without clobbering via default aria-label
    const labelledByBtn = page.getByRole("button", { name: "Hidden ancestors" })
    await expect.element(labelledByBtn).toBeVisible()
    expect(labelledByBtn.element().getAttribute("aria-label")).toBeNull()

    // Explicit aria-label honored
    await expect
      .element(page.getByRole("button", { name: "Show path" }))
      .toBeVisible()

    // Open collapsed items menu and verify disabled segment never fires onClick
    await page.getByRole("button", { name: "Collapsed path" }).click()
    const lockedItem = page.getByRole("menuitem", { name: "Locked Segment" })
    await expect.element(lockedItem).toBeVisible()
    expect(lockedItem.element().getAttribute("aria-disabled")).toBe("true")
    ;(lockedItem.element() as HTMLElement).click()
    expect(onDisabledClick).not.toHaveBeenCalled()

    expect((await runPortalAxe(document.body)).violations).toEqual([])
    await userEvent.click(
      page.getByRole("menuitem", { name: "Active Segment" }),
    )
    expect(onEnabledClick).toHaveBeenCalledTimes(1)
    await view.unmount()
  })

  it("displays HoverCard and Tap navigates directly truthfully in ResponsiveHoverCardDemo below md and under Always Drawer", async () => {
    // 1. Narrow viewport (390x844) + fine pointer -> Row 2 stays "HoverCard" (never "Drawer")
    await page.viewport(390, 844)
    const narrowFine = await render(
      <ResponsiveProvider inputCapability="fine">
        <ResponsiveHoverCardDemo />
      </ResponsiveProvider>,
    )
    const row2Fine = page
      .getByText("Base UI Docs (native touch)")
      .element()
      .closest(".p-3") as HTMLElement
    expect(
      row2Fine.querySelector('[data-slot="badge"]')?.textContent?.trim(),
    ).toBe("HoverCard")
    expect(row2Fine.textContent).toContain("Hover or focus to preview")
    expect(row2Fine.textContent).not.toContain("Drawer")
    await narrowFine.unmount()

    // 2. Narrow viewport (390x844) + coarse pointer -> Row 2 displays "Tap navigates directly" (never "Drawer")
    const narrowCoarse = await render(
      <ResponsiveProvider inputCapability="coarse">
        <ResponsiveHoverCardDemo />
      </ResponsiveProvider>,
    )
    const row2Coarse = page
      .getByText("Base UI Docs (native touch)")
      .element()
      .closest(".p-3") as HTMLElement
    expect(row2Coarse.textContent).toContain("Tap navigates directly")
    expect(row2Coarse.textContent).not.toContain("Drawer")
    await narrowCoarse.unmount()

    // 3. "Always Drawer" at 1280x800 (fine + coarse) -> Row 2 stays "HoverCard" / "Tap navigates directly"
    await page.viewport(1280, 800)
    const alwaysDrawerFine = await render(
      <ResponsiveProvider
        inputCapability="fine"
        defaultResponsive={{ base: "drawer" }}
      >
        <ResponsiveHoverCardDemo />
      </ResponsiveProvider>,
    )
    const row2AlwaysFine = page
      .getByText("Base UI Docs (native touch)")
      .element()
      .closest(".p-3") as HTMLElement
    expect(
      row2AlwaysFine.querySelector('[data-slot="badge"]')?.textContent?.trim(),
    ).toBe("HoverCard")
    expect(row2AlwaysFine.textContent).not.toContain("Drawer")
    await alwaysDrawerFine.unmount()

    const alwaysDrawerCoarse = await render(
      <ResponsiveProvider
        inputCapability="coarse"
        defaultResponsive={{ base: "drawer" }}
      >
        <ResponsiveHoverCardDemo />
      </ResponsiveProvider>,
    )
    const row2AlwaysCoarse = page
      .getByText("Base UI Docs (native touch)")
      .element()
      .closest(".p-3") as HTMLElement
    expect(row2AlwaysCoarse.textContent).toContain("Tap navigates directly")
    expect(row2AlwaysCoarse.textContent).not.toContain("Drawer")
    await alwaysDrawerCoarse.unmount()
  })
})
