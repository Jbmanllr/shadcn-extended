import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { actionSheetSheetSurface } from "@/components/ui/action-sheet-sheet-surface"
import { sheetSurface } from "@/components/ui/sheet-surface"
import {
  HybridActionTooltip,
  HybridTooltipContent,
  HybridTooltipTrigger,
} from "@/components/ui/hybrid-tooltip"
import {
  AdaptiveActionBar,
  AdaptiveActionBarAction,
  AdaptiveActionBarClear,
  AdaptiveActionBarContent,
  AdaptiveActionBarCount,
  AdaptiveActionBarDescription,
  AdaptiveActionBarGroup,
  AdaptiveActionBarInput,
  AdaptiveActionBarLink,
  AdaptiveActionBarOverflow,
  AdaptiveActionBarOverflowCheckboxItem,
  AdaptiveActionBarOverflowContent,
  AdaptiveActionBarOverflowGroup,
  AdaptiveActionBarOverflowItem,
  AdaptiveActionBarOverflowLabel,
  AdaptiveActionBarOverflowRadioGroup,
  AdaptiveActionBarOverflowRadioItem,
  AdaptiveActionBarOverflowSeparator,
  AdaptiveActionBarOverflowShortcut,
  AdaptiveActionBarOverflowSub,
  AdaptiveActionBarOverflowSubContent,
  AdaptiveActionBarOverflowSubTrigger,
  AdaptiveActionBarOverflowTitle,
  AdaptiveActionBarOverflowTrigger,
  AdaptiveActionBarSelection,
  AdaptiveActionBarSeparator,
  AdaptiveActionBarTitle,
  type AdaptiveActionBarChangeEventDetails,
} from "@/components/ui/adaptive-action-bar"
import {
  AdaptiveAlertDialog,
  AdaptiveAlertDialogAction,
  AdaptiveAlertDialogCancel,
  AdaptiveAlertDialogContent,
  AdaptiveAlertDialogDescription,
  AdaptiveAlertDialogFooter,
  AdaptiveAlertDialogHeader,
  AdaptiveAlertDialogTitle,
  AdaptiveAlertDialogTrigger,
} from "@/components/ui/adaptive-alert-dialog"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
import { runPortalAxe } from "../../setup/axe"
import {
  dispatchVerticalSwipeDismiss,
  isScrollUnlocked,
  nextFrames,
  resetEmulation,
  withHydratedRoot,
} from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("AdaptiveActionBar", () => {
  it("hydrates SSR renderToString markup cleanly with zero warnings on desktop and mobile", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    await page.viewport(1200, 800)
    const desktopElement = (
      <AdaptiveActionBar open>
        <AdaptiveActionBarContent>
          <AdaptiveActionBarSelection>
            <AdaptiveActionBarCount>2 selected</AdaptiveActionBarCount>
            <AdaptiveActionBarClear />
          </AdaptiveActionBarSelection>
          <AdaptiveActionBarSeparator />
          <AdaptiveActionBarGroup>
            <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
            <AdaptiveActionBarOverflow>
              <AdaptiveActionBarOverflowTrigger />
              <AdaptiveActionBarOverflowContent>
                <AdaptiveActionBarOverflowItem>
                  Duplicate
                </AdaptiveActionBarOverflowItem>
              </AdaptiveActionBarOverflowContent>
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBarGroup>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>
    )

    await withHydratedRoot(desktopElement, async () => {
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()

      await page.getByRole("button", { name: "More actions" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Duplicate" }))
        .toBeVisible()
    })

    await page.viewport(390, 844)
    const mobileElement = (
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveActionBar open>
          <AdaptiveActionBarContent>
            <AdaptiveActionBarSelection>
              <AdaptiveActionBarCount>2 selected</AdaptiveActionBarCount>
              <AdaptiveActionBarClear />
            </AdaptiveActionBarSelection>
            <AdaptiveActionBarOverflow>
              <AdaptiveActionBarOverflowTrigger />
              <AdaptiveActionBarOverflowContent>
                <AdaptiveActionBarOverflowItem>
                  Export
                </AdaptiveActionBarOverflowItem>
              </AdaptiveActionBarOverflowContent>
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBarContent>
        </AdaptiveActionBar>
      </ResponsiveProvider>
    )

    await withHydratedRoot(mobileElement, () => {
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()
    })
  })

  it("enforces Toolbar.Root single-tab-stop arrow roving focus, skips Separator, isolates portaled Overflow items, and auto-flips Separator orientation", async () => {
    await page.viewport(1200, 800)

    const view = await render(
      <main>
        <AdaptiveActionBar open>
          <AdaptiveActionBarContent>
            <AdaptiveActionBarSelection>
              <AdaptiveActionBarCount>3 selected</AdaptiveActionBarCount>
              <AdaptiveActionBarClear />
            </AdaptiveActionBarSelection>
            <AdaptiveActionBarSeparator />
            <AdaptiveActionBarGroup>
              <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
              <AdaptiveActionBarAction>Tag</AdaptiveActionBarAction>
              <AdaptiveActionBarLink href="#export">
                Export
              </AdaptiveActionBarLink>
              <AdaptiveActionBarInput
                aria-label="Quick label"
                defaultValue=""
              />
              <AdaptiveActionBarOverflow defaultOpen>
                <AdaptiveActionBarOverflowTrigger />
                <AdaptiveActionBarOverflowContent>
                  <AdaptiveActionBarOverflowItem>
                    Overflow 1
                  </AdaptiveActionBarOverflowItem>
                  <AdaptiveActionBarOverflowItem>
                    Overflow 2
                  </AdaptiveActionBarOverflowItem>
                  <AdaptiveActionBarOverflowItem>
                    Overflow 3
                  </AdaptiveActionBarOverflowItem>
                  <AdaptiveActionBarOverflowItem>
                    Overflow 4
                  </AdaptiveActionBarOverflowItem>
                </AdaptiveActionBarOverflowContent>
              </AdaptiveActionBarOverflow>
            </AdaptiveActionBarGroup>
          </AdaptiveActionBarContent>
        </AdaptiveActionBar>
      </main>,
    )

    const toolbar = document.querySelector<HTMLElement>('[role="toolbar"]')
    expect(toolbar).not.toBeNull()
    expect(toolbar?.getAttribute("aria-orientation")).toBe("horizontal")

    // Horizontal toolbar -> Separator auto-inverts to vertical
    const separator = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-action-bar-separator"]',
    )
    expect(separator?.getAttribute("data-orientation")).toBe("vertical")

    // Portaled overflow menu items must NEVER render Toolbar.* primitives
    await expect
      .element(page.getByRole("menuitem", { name: "Overflow 1" }))
      .toBeVisible()
    const overflowMenu = document.querySelector<HTMLElement>(
      '[data-slot="dropdown-menu-content"]',
    )
    expect(overflowMenu).not.toBeNull()
    expect(
      overflowMenu?.querySelector(
        '[data-slot="adaptive-action-bar-action"], [data-slot="adaptive-action-bar-clear"]',
      ),
    ).toBeNull()

    // Single tab stop across inline toolbar items (excluding Base UI focus guards around open trigger)
    const tabZeroItems = toolbar?.querySelectorAll(
      '[tabindex="0"]:not([data-base-ui-focus-guard])',
    )
    expect(tabZeroItems?.length).toBe(1)
    const rovingMinusOneItems = toolbar?.querySelectorAll('[tabindex="-1"]')
    expect(rovingMinusOneItems?.length).toBe(5)

    const clearBtn = document.querySelector<HTMLButtonElement>(
      '[aria-label="Clear selection"]',
    )
    const archiveBtn = page.getByRole("button", { name: "Archive" }).element()
    const tagBtn = page.getByRole("button", { name: "Tag" }).element()
    const exportLink = page.getByRole("link", { name: "Export" }).element()
    const quickInput = page
      .getByRole("textbox", { name: "Quick label" })
      .element()
    const overflowBtn = document.querySelector<HTMLButtonElement>(
      '[aria-label="More actions"]',
    )

    expect(clearBtn).not.toBeNull()
    expect(overflowBtn).not.toBeNull()

    // Let Base UI finish defaultOpen menu initial-focus settlement before moving focus to Clear
    await nextFrames(2)

    // Focus Clear and walk ArrowRight across inline items + OverflowTrigger, skipping Separator & portaled Overflow items
    clearBtn?.focus()
    expect(document.activeElement).toBe(clearBtn)

    await userEvent.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(archiveBtn)

    await userEvent.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(tagBtn)

    await userEvent.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(exportLink)

    await userEvent.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(quickInput)

    await userEvent.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(overflowBtn)

    // Loops back to Clear (never enters portaled Overflow items!)
    await userEvent.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(clearBtn)

    // ArrowLeft wraps back to OverflowTrigger
    await userEvent.keyboard("{ArrowLeft}")
    expect(document.activeElement).toBe(overflowBtn)

    // Single polite status region lives solely on the persistent root live region (CODING_STANDARDS.md §3)
    const countEl = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-action-bar-count"]',
    )
    expect(countEl?.getAttribute("role")).toBeNull()
    expect(countEl?.getAttribute("aria-live")).toBeNull()
    expect(countEl?.getAttribute("aria-atomic")).toBeNull()
    expect(getComputedStyle(countEl!).fontVariantNumeric).toContain(
      "tabular-nums",
    )
    const liveRegions = document.querySelectorAll(
      '[role="status"], [aria-live]',
    )
    expect(liveRegions.length).toBe(1)
    expect(liveRegions[0]?.getAttribute("data-slot")).toBe(
      "adaptive-action-bar-live-region",
    )
    expect(liveRegions[0]?.getAttribute("role")).toBe("status")
    expect(liveRegions[0]?.getAttribute("aria-live")).toBe("polite")
    expect(liveRegions[0]?.getAttribute("aria-atomic")).toBe("true")

    await view.unmount()

    // Right-edge Sheet -> vertical toolbar -> Separator auto-inverts to horizontal
    const verticalView = await render(
      <main>
        <AdaptiveActionBar
          open
          sheetSurface={sheetSurface}
          responsive={{ base: "sheet-right" }}
        >
          <AdaptiveActionBarContent>
            <AdaptiveActionBarAction>One</AdaptiveActionBarAction>
            <AdaptiveActionBarSeparator />
            <AdaptiveActionBarAction>Two</AdaptiveActionBarAction>
          </AdaptiveActionBarContent>
        </AdaptiveActionBar>
      </main>,
    )

    const verticalToolbar =
      document.querySelector<HTMLElement>('[role="toolbar"]')
    expect(verticalToolbar?.getAttribute("data-orientation")).toBe("vertical")
    const horizontalSeparator = document.querySelector<HTMLElement>(
      '[data-slot="adaptive-action-bar-separator"]',
    )
    expect(horizontalSeparator?.getAttribute("data-orientation")).toBe(
      "horizontal",
    )

    await verticalView.unmount()
  })

  it("supports disabled Action with focusableWhenDisabled under inverted HybridTooltipTrigger and Action wrapping AdaptiveAlertDialogTrigger via render", async () => {
    await page.viewport(1200, 800)
    const onDeleteConfirmed = vi.fn()

    function CompositionFixture() {
      const [deleteDisabled, setDeleteDisabled] = useState(false)
      return (
        <TooltipProvider delay={0}>
          <main>
            <button
              type="button"
              onClick={() => setDeleteDisabled((current) => !current)}
            >
              Toggle delete disabled
            </button>
            <AdaptiveActionBar open>
              <AdaptiveActionBarContent>
                <AdaptiveActionBarClear />
                <HybridActionTooltip>
                  <HybridTooltipTrigger
                    render={
                      <AdaptiveActionBarAction disabled>
                        Locked Export
                      </AdaptiveActionBarAction>
                    }
                  />
                  <HybridTooltipContent>
                    Select an unlocked item to export
                  </HybridTooltipContent>
                </HybridActionTooltip>

                <AdaptiveAlertDialog>
                  <AdaptiveActionBarAction
                    variant="destructive"
                    disabled={deleteDisabled}
                    render={<AdaptiveAlertDialogTrigger />}
                  >
                    Delete Selected
                  </AdaptiveActionBarAction>
                  <AdaptiveAlertDialogContent>
                    <AdaptiveAlertDialogHeader>
                      <AdaptiveAlertDialogTitle>
                        Confirm bulk delete
                      </AdaptiveAlertDialogTitle>
                      <AdaptiveAlertDialogDescription>
                        This permanently removes the selected rows.
                      </AdaptiveAlertDialogDescription>
                    </AdaptiveAlertDialogHeader>
                    <AdaptiveAlertDialogFooter>
                      <AdaptiveAlertDialogCancel>
                        Cancel
                      </AdaptiveAlertDialogCancel>
                      <AdaptiveAlertDialogAction onClick={onDeleteConfirmed}>
                        Confirm Delete
                      </AdaptiveAlertDialogAction>
                    </AdaptiveAlertDialogFooter>
                  </AdaptiveAlertDialogContent>
                </AdaptiveAlertDialog>
              </AdaptiveActionBarContent>
            </AdaptiveActionBar>
          </main>
        </TooltipProvider>
      )
    }

    const view = await render(<CompositionFixture />)

    const clearBtn = document.querySelector<HTMLButtonElement>(
      '[aria-label="Clear selection"]',
    )
    const lockedExportBtn = page
      .getByRole("button", { name: "Locked Export" })
      .element() as HTMLButtonElement
    const deleteBtn = page
      .getByRole("button", { name: "Delete Selected" })
      .element() as HTMLButtonElement

    // Disabled Action stays focusable (focusableWhenDisabled = true, aria-disabled="true")
    expect(lockedExportBtn.getAttribute("aria-disabled")).toBe("true")
    expect(lockedExportBtn.hasAttribute("disabled")).toBe(false)

    clearBtn?.focus()
    await userEvent.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(lockedExportBtn)

    // Inverted HybridTooltipTrigger opens tooltip on focus of disabled Action
    await expect
      .element(page.getByText("Select an unlocked item to export"))
      .toBeVisible()

    // ArrowRight continues to Delete Selected (Action wrapping AdaptiveAlertDialogTrigger)
    await userEvent.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(deleteBtn)

    // Clicking Delete Selected opens AdaptiveAlertDialog
    await page.getByRole("button", { name: "Delete Selected" }).click()
    await expect
      .element(page.getByRole("alertdialog", { name: "Confirm bulk delete" }))
      .toBeVisible()
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect
      .poll(() => document.querySelector('[role="alertdialog"]'))
      .toBeNull()

    // Disabling Action forwards disabled to wrapped AdaptiveAlertDialogTrigger
    await page.getByRole("button", { name: "Toggle delete disabled" }).click()
    await expect
      .poll(() => deleteBtn.getAttribute("aria-disabled"))
      .toBe("true")

    await view.unmount()
  })

  it("keeps background interactive, omits Sheet backdrop, unlocks scroll, and honors cancelable non-modal Drawer/Sheet dismissal", async () => {
    const reasons: string[] = []
    let cancelNext = false

    function NonModalTableFixture({
      responsive,
    }: {
      readonly responsive: "md" | { readonly base: "sheet-bottom" }
    }) {
      const [selected, setSelected] = useState<readonly string[]>([])

      const toggle = (id: string) => {
        setSelected((current) =>
          current.includes(id)
            ? current.filter((item) => item !== id)
            : [...current, id],
        )
      }

      const handleOpenChange = (
        nextOpen: boolean,
        details: AdaptiveActionBarChangeEventDetails,
      ) => {
        if (!nextOpen) {
          reasons.push(details.reason)
          if (cancelNext) {
            details.cancel()
            return
          }
          setSelected([])
        }
      }

      return (
        <main className="min-h-[1600px] p-4">
          <div className="flex flex-col gap-2">
            {["Row 1", "Row 2", "Row 3"].map((row) => (
              <label key={row} className="flex items-center gap-2">
                <input
                  type="checkbox"
                  aria-label={row}
                  checked={selected.includes(row)}
                  onChange={() => toggle(row)}
                />
                <span>{row}</span>
              </label>
            ))}
          </div>
          <AdaptiveActionBar
            sheetSurface={sheetSurface}
            responsive={responsive}
            open={selected.length > 0}
            onOpenChange={handleOpenChange}
          >
            <AdaptiveActionBarContent>
              <AdaptiveActionBarSelection>
                <AdaptiveActionBarCount>
                  {selected.length} selected
                </AdaptiveActionBarCount>
                <AdaptiveActionBarClear />
              </AdaptiveActionBarSelection>
              <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
            </AdaptiveActionBarContent>
          </AdaptiveActionBar>
        </main>
      )
    }

    // 1. Non-modal Drawer (< md with responsive="md")
    await page.viewport(390, 844)
    const drawerView = await render(<NonModalTableFixture responsive="md" />)

    const row1 = page
      .getByRole("checkbox", { name: "Row 1" })
      .element() as HTMLInputElement
    row1.focus()
    await page.getByRole("checkbox", { name: "Row 1" }).click()

    await expect
      .element(page.getByRole("dialog", { name: "Selection actions" }))
      .toHaveAttribute("data-surface", "drawer")

    // Focus stays on Row 1 (initialFocus={false} on non-modal Drawer)
    expect(document.activeElement).toBe(row1)
    // Zero DrawerOverlay backdrop and zero outside aria-hidden="true"
    expect(document.querySelector('[data-slot="drawer-overlay"]')).toBeNull()
    expect(
      document.querySelector("main")?.getAttribute("aria-hidden"),
    ).toBeNull()
    expect(isScrollUnlocked()).toBe(true)

    // Clicking Row 2 and Row 3 selects them without dismissing (disablePointerDismissal default)
    await page.getByRole("checkbox", { name: "Row 2" }).click()
    await page.getByRole("checkbox", { name: "Row 3" }).click()
    await expect
      .element(
        page
          .getByRole("dialog", { name: "Selection actions" })
          .getByText("3 selected"),
      )
      .toBeVisible()

    // Cancelable Clear
    cancelNext = true
    await page.getByRole("button", { name: "Clear selection" }).click()
    expect(reasons).toContain("clear-button")
    await expect
      .element(page.getByRole("dialog", { name: "Selection actions" }))
      .toBeVisible()

    // Cancelable Escape
    await userEvent.keyboard("{Escape}")
    expect(reasons).toContain("escape-key")
    await expect
      .element(page.getByRole("dialog", { name: "Selection actions" }))
      .toBeVisible()

    // Uncanceled swipe-down dismisses Drawer with reason === "swipe"
    cancelNext = false
    const drawerPopup = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )
    expect(drawerPopup).not.toBeNull()
    await dispatchVerticalSwipeDismiss(drawerPopup!, { maxStartYOffset: 32 })
    await expect.poll(() => reasons.includes("swipe")).toBe(true)
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()

    // Re-open and verify uncanceled Clear closes cleanly
    await page.getByRole("checkbox", { name: "Row 1" }).click()
    await expect.element(page.getByText("1 selected")).toBeVisible()
    await page.getByRole("button", { name: "Clear selection" }).click()
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()

    await drawerView.unmount()

    // 2. Non-modal Sheet (reusing ResponsiveNonModalSheetContent -> zero backdrop!)
    reasons.length = 0
    cancelNext = false
    const sheetView = await render(
      <NonModalTableFixture responsive={{ base: "sheet-bottom" }} />,
    )

    const sheetRow1 = page
      .getByRole("checkbox", { name: "Row 1" })
      .element() as HTMLInputElement
    sheetRow1.focus()
    await page.getByRole("checkbox", { name: "Row 1" }).click()

    await expect
      .element(page.getByRole("dialog", { name: "Selection actions" }))
      .toHaveAttribute("data-surface", "sheet")

    // Stock SheetOverlay hidden via Option 2 CSS :has(~) -> Rows 2 & 3 stay clickable, scroll unlocked, Row 1 keeps focus
    const hiddenSheetOverlay = document.querySelector<HTMLElement>(
      '[data-slot="sheet-overlay"]',
    )
    expect(hiddenSheetOverlay).not.toBeNull()
    expect(getComputedStyle(hiddenSheetOverlay!).display).toBe("none")
    expect(document.activeElement).toBe(sheetRow1)
    expect(isScrollUnlocked()).toBe(true)

    await page.getByRole("checkbox", { name: "Row 2" }).click()
    await page.getByRole("checkbox", { name: "Row 3" }).click()
    await expect
      .element(
        page
          .getByRole("dialog", { name: "Selection actions" })
          .getByText("3 selected"),
      )
      .toBeVisible()

    // Cancelable Escape on Sheet
    cancelNext = true
    await userEvent.keyboard("{Escape}")
    expect(reasons).toContain("escape-key")
    await expect
      .element(page.getByRole("dialog", { name: "Selection actions" }))
      .toBeVisible()

    cancelNext = false
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="sheet-content"]'))
      .toBeNull()

    await sheetView.unmount()
  })

  it("adapts Overflow across modal Drawer Action Sheet, Sheet single-level pop, DropdownMenu side='top', and bar Escape", async () => {
    const barDismissReasons: string[] = []

    function OverflowFixture({
      overflowResponsive,
    }: {
      readonly overflowResponsive?: undefined | { readonly base: "sheet-right" }
    }) {
      const [barOpen, setBarOpen] = useState(true)
      const [notify, setNotify] = useState(false)
      const [priority, setPriority] = useState("normal")

      return (
        <main>
          <input type="text" aria-label="Page search" />
          <AdaptiveActionBar
            open={barOpen}
            onOpenChange={(nextOpen, details) => {
              if (!nextOpen) {
                barDismissReasons.push(details.reason)
                setBarOpen(false)
              }
            }}
          >
            <AdaptiveActionBarContent>
              <AdaptiveActionBarSelection>
                <AdaptiveActionBarCount>2 selected</AdaptiveActionBarCount>
                <AdaptiveActionBarClear />
              </AdaptiveActionBarSelection>
              <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
              <AdaptiveActionBarOverflow
                sheetSurface={actionSheetSheetSurface}
                responsive={overflowResponsive}
              >
                <AdaptiveActionBarOverflowTrigger />
                <AdaptiveActionBarOverflowContent>
                  <AdaptiveActionBarOverflowTitle>
                    More Bulk Actions
                  </AdaptiveActionBarOverflowTitle>
                  <AdaptiveActionBarOverflowGroup>
                    <AdaptiveActionBarOverflowLabel>
                      Options
                    </AdaptiveActionBarOverflowLabel>
                    <AdaptiveActionBarOverflowCheckboxItem
                      checked={notify}
                      onCheckedChange={(checked) => setNotify(checked)}
                    >
                      Notify owners
                    </AdaptiveActionBarOverflowCheckboxItem>
                    <AdaptiveActionBarOverflowItem>
                      Export CSV
                      <AdaptiveActionBarOverflowShortcut>
                        ⌘E
                      </AdaptiveActionBarOverflowShortcut>
                    </AdaptiveActionBarOverflowItem>
                  </AdaptiveActionBarOverflowGroup>
                  <AdaptiveActionBarOverflowSeparator />
                  <AdaptiveActionBarOverflowRadioGroup
                    value={priority}
                    onValueChange={(next) => setPriority(next)}
                  >
                    <AdaptiveActionBarOverflowRadioItem value="normal">
                      Normal priority
                    </AdaptiveActionBarOverflowRadioItem>
                    <AdaptiveActionBarOverflowRadioItem value="high">
                      High priority
                    </AdaptiveActionBarOverflowRadioItem>
                  </AdaptiveActionBarOverflowRadioGroup>
                  <AdaptiveActionBarOverflowSeparator />
                  <AdaptiveActionBarOverflowSub>
                    <AdaptiveActionBarOverflowSubTrigger>
                      Move to
                    </AdaptiveActionBarOverflowSubTrigger>
                    <AdaptiveActionBarOverflowSubContent>
                      <AdaptiveActionBarOverflowItem>
                        Archive Folder
                      </AdaptiveActionBarOverflowItem>
                    </AdaptiveActionBarOverflowSubContent>
                  </AdaptiveActionBarOverflowSub>
                </AdaptiveActionBarOverflowContent>
              </AdaptiveActionBarOverflow>
            </AdaptiveActionBarContent>
          </AdaptiveActionBar>
        </main>
      )
    }

    // 1. Mobile (< md): default Overflow -> modal Drawer Action Sheet + >=44px rows + nested Sub + layered Escape
    await page.viewport(390, 844)
    const mobileView = await render(<OverflowFixture />)

    // External editable input: Escape must NOT dismiss the bar
    const pageSearch = page
      .getByRole("textbox", { name: "Page search" })
      .element() as HTMLInputElement
    pageSearch.focus()
    await userEvent.keyboard("{Escape}")
    expect(barDismissReasons).toEqual([])
    await expect.element(page.getByRole("toolbar")).toBeVisible()

    // Open Overflow Drawer Action Sheet
    await page.getByRole("button", { name: "More actions" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "More Bulk Actions" }))
      .toHaveAttribute("data-surface", "drawer")
    // Modal backdrop present for Overflow Drawer
    expect(
      document.querySelector('[data-slot="drawer-overlay"]'),
    ).not.toBeNull()

    // Action Sheet row height >= 44px
    const exportRow = page
      .getByRole("menuitem", { name: /Export CSV/ })
      .element() as HTMLElement
    expect(exportRow.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
    // Shortcut omitted on Drawer
    expect(
      document.querySelector('[data-slot="action-sheet-shortcut"]'),
    ).toBeNull()

    // CheckboxItem defaults closeOnClick = false (stays open & toggles)
    await page.getByRole("menuitemcheckbox", { name: "Notify owners" }).click()
    await expect
      .element(page.getByRole("menuitemcheckbox", { name: "Notify owners" }))
      .toHaveAttribute("aria-checked", "true")

    // Open nested Sub Drawer
    await page.getByRole("menuitem", { name: "Move to" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Archive Folder" }))
      .toBeVisible()

    // First Escape pops nested Sub Drawer only (modal Overflow Drawer keeps background toolbar inert/aria-hidden until closed)
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(1)
    expect(barDismissReasons).toEqual([])
    expect(
      document.querySelector('[data-slot="adaptive-action-bar-content"]'),
    ).not.toBeNull()

    // Second Escape closes Overflow Drawer, leaving the action bar open!
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    expect(barDismissReasons).toEqual([])
    await expect.element(page.getByRole("toolbar")).toBeVisible()

    // Third Escape (now with Overflow closed) dismisses the bar itself!
    await userEvent.keyboard("{Escape}")
    await expect.poll(() => barDismissReasons).toEqual(["escape-key"])
    await expect
      .poll(() => document.querySelector('[role="toolbar"]'))
      .toBeNull()

    await mobileView.unmount()

    // 2. Sheet Overflow single-level Escape pop via enclosing Sheet onOpenChange + details.cancel()
    barDismissReasons.length = 0
    const sheetOverflowView = await render(
      <OverflowFixture overflowResponsive={{ base: "sheet-right" }} />,
    )

    await page.getByRole("button", { name: "More actions" }).click()
    await expect
      .element(page.getByRole("dialog", { name: "More Bulk Actions" }))
      .toHaveAttribute("data-surface", "sheet")

    // Drill down into Sub inside single-portal Sheet
    await page.getByRole("menuitem", { name: "Move to" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Archive Folder" }))
      .toBeVisible()
    const drilldownEl = document.querySelector<HTMLElement>(
      '[data-slot="drilldown"]',
    )
    expect(drilldownEl?.getAttribute("data-depth")).toBe("1")

    // First Escape intercepts via Sheet onOpenChange + details.cancel() and pops to depth 0 without closing Sheet!
    await userEvent.keyboard("{Escape}")
    await expect.poll(() => drilldownEl?.getAttribute("data-depth")).toBe("0")
    await expect
      .element(page.getByRole("dialog", { name: "More Bulk Actions" }))
      .toBeVisible()
    // Focus returns to Move to SubTrigger
    expect(document.activeElement).toBe(
      page.getByRole("menuitem", { name: "Move to" }).element(),
    )

    // Second Escape closes the Overflow Sheet while leaving the bar open
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="sheet-content"]'))
      .toBeNull()
    expect(barDismissReasons).toEqual([])
    await expect.element(page.getByRole("toolbar")).toBeVisible()

    await sheetOverflowView.unmount()

    // 3. Desktop (>= md): Overflow opens host DropdownMenu with side="top"
    barDismissReasons.length = 0
    await page.viewport(1200, 800)
    const desktopView = await render(<OverflowFixture />)

    await page.getByRole("button", { name: "More actions" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: /Export CSV/ }))
      .toBeVisible()
    const dropdownPopup = document.querySelector<HTMLElement>(
      '[data-slot="dropdown-menu-content"]',
    )
    expect(dropdownPopup?.getAttribute("data-side")).toBe("top")
    expect(dropdownPopup?.getAttribute("data-align")).toBe("end")

    // Escape closes DropdownMenu first, leaving bar open
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="dropdown-menu-content"]'))
      .toBeNull()
    expect(barDismissReasons).toEqual([])
    await expect.element(page.getByRole("toolbar")).toBeVisible()

    // isComposing Escape is ignored on "bar"
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
        isComposing: true,
      }),
    )
    expect(barDismissReasons).toEqual([])
    await expect.element(page.getByRole("toolbar")).toBeVisible()

    await desktopView.unmount()
  })

  it("inherits nested Overflow Drawer edge, attaches vertical snapPoints, strips horizontal snapPoints, tracks visualViewport, and passes axe", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. Nested Overflow Drawer inherits outer Drawer Edge Direction ("top") + vertical top snapPoints direct padding
    await page.viewport(390, 844)
    const nestedTopView = await render(
      <main>
        <AdaptiveActionBar
          open
          responsive={{ base: "drawer-top" }}
          drawerProps={{ snapPoints: ["96px", 0.5] }}
        >
          <AdaptiveActionBarContent>
            <AdaptiveActionBarTitle>Top Bulk Actions</AdaptiveActionBarTitle>
            <AdaptiveActionBarDescription>
              Bulk controls anchored to top.
            </AdaptiveActionBarDescription>
            <AdaptiveActionBarSelection>
              <AdaptiveActionBarCount>4 selected</AdaptiveActionBarCount>
              <AdaptiveActionBarClear />
            </AdaptiveActionBarSelection>
            <AdaptiveActionBarOverflow>
              <AdaptiveActionBarOverflowTrigger />
              <AdaptiveActionBarOverflowContent>
                <AdaptiveActionBarOverflowTitle>
                  Nested Overflow
                </AdaptiveActionBarOverflowTitle>
                <AdaptiveActionBarOverflowItem>
                  Duplicate
                </AdaptiveActionBarOverflowItem>
              </AdaptiveActionBarOverflowContent>
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBarContent>
        </AdaptiveActionBar>
      </main>,
    )

    const outerPopup = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )
    expect(outerPopup).not.toBeNull()
    expect(outerPopup?.getAttribute("data-edge")).toBe("top")
    expect(outerPopup?.hasAttribute("data-snap-points")).toBe(true)
    await expect
      .poll(() => Number.parseFloat(getComputedStyle(outerPopup!).paddingTop))
      .toBeGreaterThan(0)

    // Opening Overflow inside outer top Drawer inherits edge="top" / swipeDirection="up"
    await page.getByRole("button", { name: "More actions" }).click()
    const popups = document.querySelectorAll<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )
    expect(popups.length).toBe(2)
    expect(popups[1]?.getAttribute("data-edge")).toBe("top")
    expect(popups[1]?.getAttribute("data-swipe-direction")).toBe("up")

    // Escape closes only nested Overflow Drawer and returns focus to OverflowTrigger
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(1)

    // axe-core clean on Drawer Surface
    const drawerAxe = await runPortalAxe()
    expect(drawerAxe.violations).toEqual([])

    await nestedTopView.unmount()

    // 2. Horizontal Drawer snapPoints stripped + one-time dev warning
    const horizView = await render(
      <main>
        <AdaptiveActionBar
          open
          responsive={{ base: "drawer-right" }}
          drawerProps={{ snapPoints: ["120px", 0.5] }}
        >
          <AdaptiveActionBarContent>
            <AdaptiveActionBarAction>Inspect</AdaptiveActionBarAction>
          </AdaptiveActionBarContent>
        </AdaptiveActionBar>
      </main>,
    )

    const horizPopup = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )
    expect(horizPopup?.getAttribute("data-edge")).toBe("right")
    expect(horizPopup?.hasAttribute("data-snap-points")).toBe(false)
    await expect
      .poll(() =>
        warnSpy.mock.calls.some((args) =>
          String(args[0]).includes("snapPoints"),
        ),
      )
      .toBe(true)

    await horizView.unmount()

    // 3. Simulated visualViewport updates --action-bar-keyboard-inset & data-keyboard-open with ZERO extra React renders
    let renderCount = 0
    function KeyboardTrackingFixture() {
      renderCount += 1
      return (
        <main>
          <AdaptiveActionBar open>
            <AdaptiveActionBarContent position="fixed" anchor="bottom">
              <AdaptiveActionBarSelection>
                <AdaptiveActionBarCount>2 selected</AdaptiveActionBarCount>
                <AdaptiveActionBarClear />
              </AdaptiveActionBarSelection>
              <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
            </AdaptiveActionBarContent>
          </AdaptiveActionBar>
        </main>
      )
    }

    const listeners = new Map<string, Set<EventListener>>()
    const fakeVisualViewport = {
      height: window.innerHeight,
      offsetTop: 0,
      scale: 1,
      addEventListener(type: string, listener: EventListener) {
        let bucket = listeners.get(type)
        if (!bucket) {
          bucket = new Set()
          listeners.set(type, bucket)
        }
        bucket.add(listener)
      },
      removeEventListener(type: string, listener: EventListener) {
        listeners.get(type)?.delete(listener)
      },
    }
    const originalVVDescriptor = Object.getOwnPropertyDescriptor(
      window,
      "visualViewport",
    )
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      get: () => fakeVisualViewport,
    })

    try {
      const kbView = await render(<KeyboardTrackingFixture />)
      await nextFrames(2)
      const countBeforeKeyboard = renderCount

      const barEl = document.querySelector<HTMLElement>(
        '[data-slot="adaptive-action-bar-content"]',
      )
      expect(barEl).not.toBeNull()
      expect(barEl?.hasAttribute("data-keyboard-open")).toBe(false)

      // Sub-threshold browser toolbar shift (56px < 120px) keeps inset at 0px and omits data-keyboard-open
      fakeVisualViewport.height = window.innerHeight - 56
      for (const listener of listeners.get("resize") ?? []) {
        listener(new Event("resize"))
      }

      expect(barEl?.style.getPropertyValue("--action-bar-keyboard-inset")).toBe(
        "0px",
      )
      expect(barEl?.hasAttribute("data-keyboard-open")).toBe(false)
      expect(renderCount).toBe(countBeforeKeyboard)

      // Simulate virtual keyboard opening by 300px
      fakeVisualViewport.height = window.innerHeight - 300
      for (const listener of listeners.get("resize") ?? []) {
        listener(new Event("resize"))
      }

      expect(barEl?.style.getPropertyValue("--action-bar-keyboard-inset")).toBe(
        "300px",
      )
      expect(barEl?.hasAttribute("data-keyboard-open")).toBe(true)
      // Zero React re-renders during keyboard animation
      expect(renderCount).toBe(countBeforeKeyboard)

      // axe-core clean on "bar" Surface
      const barAxe = await runPortalAxe()
      expect(barAxe.violations).toEqual([])

      await kbView.unmount()
    } finally {
      if (originalVVDescriptor) {
        Object.defineProperty(window, "visualViewport", originalVVDescriptor)
      }
    }

    // 4. Live "bar" <-> "drawer" <-> "sheet" resize lifts uncontrolled open while resetting open Overflow, + Sheet axe-core
    await page.viewport(390, 844)
    const resizeView = await render(
      <main>
        <AdaptiveActionBar
          defaultOpen
          sheetSurface={sheetSurface}
          responsive={{
            base: "drawer",
            sm: "sheet-bottom",
            lg: "bar",
          }}
        >
          <AdaptiveActionBarContent>
            <AdaptiveActionBarTitle>Bulk Actions</AdaptiveActionBarTitle>
            <AdaptiveActionBarSelection>
              <AdaptiveActionBarCount>2 selected</AdaptiveActionBarCount>
              <AdaptiveActionBarClear />
            </AdaptiveActionBarSelection>
            <AdaptiveActionBarOverflow>
              <AdaptiveActionBarOverflowTrigger />
              <AdaptiveActionBarOverflowContent>
                <AdaptiveActionBarOverflowItem>
                  Duplicate
                </AdaptiveActionBarOverflowItem>
              </AdaptiveActionBarOverflowContent>
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBarContent>
        </AdaptiveActionBar>
      </main>,
    )

    // Starts on Drawer (< sm)
    await expect
      .element(page.getByRole("dialog", { name: "Bulk Actions" }))
      .toHaveAttribute("data-surface", "drawer")

    // Open Overflow Drawer
    await page.getByRole("button", { name: "More actions" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Duplicate" }))
      .toBeVisible()

    // Resize to sm (700px -> Sheet): outer uncontrolled open survives, open Overflow resets to closed!
    await page.viewport(700, 800)
    await expect
      .element(page.getByRole("dialog", { name: "Bulk Actions" }))
      .toHaveAttribute("data-surface", "sheet")
    await expect
      .poll(() => document.querySelector('[role="menuitem"]'))
      .toBeNull()

    // axe-core clean on Sheet Surface
    const sheetAxe = await runPortalAxe()
    expect(sheetAxe.violations).toEqual([])

    // Resize to lg (1200px -> bar): outer uncontrolled open survives
    await page.viewport(1200, 800)
    await expect
      .element(page.getByRole("toolbar"))
      .toHaveAttribute("data-surface", "bar")

    await resizeView.unmount()
  })

  it("wraps floating bar actions inside its pill border with zero overflow on 390px mobile viewports", async () => {
    await page.viewport(390, 844)

    const view = await render(
      <div className="p-4">
        <div data-testid="action-bar-card" className="rounded-lg border p-4">
          <AdaptiveActionBar open>
            <AdaptiveActionBarContent position="sticky" anchor="bottom">
              <AdaptiveActionBarSelection>
                <AdaptiveActionBarCount>2 selected</AdaptiveActionBarCount>
                <AdaptiveActionBarClear />
              </AdaptiveActionBarSelection>
              <AdaptiveActionBarSeparator />
              <AdaptiveActionBarGroup>
                <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
                <AdaptiveActionBarAction variant="outline">
                  Delete
                </AdaptiveActionBarAction>
                <AdaptiveActionBarOverflow>
                  <AdaptiveActionBarOverflowTrigger />
                  <AdaptiveActionBarOverflowContent>
                    <AdaptiveActionBarOverflowItem>
                      Duplicate
                    </AdaptiveActionBarOverflowItem>
                  </AdaptiveActionBarOverflowContent>
                </AdaptiveActionBarOverflow>
              </AdaptiveActionBarGroup>
            </AdaptiveActionBarContent>
          </AdaptiveActionBar>
        </div>
      </div>,
    )

    try {
      await nextFrames(3)
      const card = page.getByTestId("action-bar-card").element() as HTMLElement
      const bar = document.querySelector<HTMLElement>(
        '[data-slot="adaptive-action-bar-content"]',
      )!
      expect(bar).not.toBeNull()
      expect(bar.getAttribute("data-surface")).toBe("bar")
      expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth)

      const barRect = bar.getBoundingClientRect()
      const cardRect = card.getBoundingClientRect()
      expect(barRect.right).toBeLessThanOrEqual(cardRect.right + 1)

      for (const name of [
        "Clear selection",
        "Archive",
        "Delete",
        "More actions",
      ]) {
        const control = page
          .getByRole("button", { name })
          .element() as HTMLElement
        const rect = control.getBoundingClientRect()
        expect(rect.left).toBeGreaterThanOrEqual(barRect.left - 1)
        expect(rect.right).toBeLessThanOrEqual(barRect.right + 1)
        expect(rect.right).toBeLessThanOrEqual(cardRect.right + 1)
      }
    } finally {
      await view.unmount()
    }

    // Vertical bar orientation keeps flex-wrap: nowrap
    const verticalView = await render(
      <AdaptiveActionBar open orientation="vertical">
        <AdaptiveActionBarContent>
          <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
          <AdaptiveActionBarAction>Delete</AdaptiveActionBarAction>
        </AdaptiveActionBarContent>
      </AdaptiveActionBar>,
    )
    try {
      await nextFrames(2)
      const verticalBar = document.querySelector<HTMLElement>(
        '[data-slot="adaptive-action-bar-content"]',
      )!
      expect(getComputedStyle(verticalBar).flexWrap).toBe("nowrap")
    } finally {
      await verticalView.unmount()
    }
  })

  it("preserves automatic trigger-linked aria-labelledby on dropdown Overflow and syncs custom-render AdaptiveActionBarTitle id", async () => {
    await page.viewport(1024, 768)
    const dropdownView = await render(
      <main className="p-12">
        <AdaptiveActionBar open>
          <AdaptiveActionBarContent>
            <AdaptiveActionBarOverflow responsive={{ base: "dropdown" }}>
              <AdaptiveActionBarOverflowTrigger>
                Bulk overflow
              </AdaptiveActionBarOverflowTrigger>
              <AdaptiveActionBarOverflowContent>
                <AdaptiveActionBarOverflowItem>
                  Duplicate
                </AdaptiveActionBarOverflowItem>
              </AdaptiveActionBarOverflowContent>
            </AdaptiveActionBarOverflow>
          </AdaptiveActionBarContent>
        </AdaptiveActionBar>
      </main>,
    )

    try {
      const trigger = page.getByRole("button", { name: "Bulk overflow" })
      await trigger.click()
      const menu = page.getByRole("menu")
      await expect.element(menu).toBeVisible()
      const labelledBy = menu.element().getAttribute("aria-labelledby")
      expect(labelledBy).toBeTruthy()
      expect(document.getElementById(labelledBy!)).toBe(trigger.element())
      expect((await runPortalAxe(menu.element())).violations).toEqual([])
    } finally {
      await dropdownView.unmount()
    }

    await page.viewport(390, 844)
    const drawerView = await render(
      <main className="p-6">
        <AdaptiveActionBar open responsive={{ base: "drawer" }}>
          <AdaptiveActionBarContent>
            <AdaptiveActionBarTitle
              render={(props) => <h4 {...props} id="custom-ab-title-id" />}
            >
              Custom Action Bar Title
            </AdaptiveActionBarTitle>
            <AdaptiveActionBarAction>Archive</AdaptiveActionBarAction>
          </AdaptiveActionBarContent>
        </AdaptiveActionBar>
      </main>,
    )

    try {
      const toolbar = page.getByRole("toolbar")
      await expect
        .poll(() => toolbar.element().getAttribute("aria-labelledby"))
        .toBe("custom-ab-title-id")
      expect(document.getElementById("custom-ab-title-id")?.textContent).toBe(
        "Custom Action Bar Title",
      )
    } finally {
      await drawerView.unmount()
    }
  })
})
