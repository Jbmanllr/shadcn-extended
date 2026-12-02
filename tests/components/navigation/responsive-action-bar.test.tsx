import { useState } from "react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { ResponsiveActionBarDemo } from "../../../registry/base/examples/navigation/responsive-action-bar-demo"
import {
  HybridActionTooltip,
  HybridTooltipContent,
  HybridTooltipTrigger,
} from "@/components/ui/hybrid-tooltip"
import {
  ResponsiveActionBar,
  ResponsiveActionBarAction,
  ResponsiveActionBarClear,
  ResponsiveActionBarContent,
  ResponsiveActionBarCount,
  ResponsiveActionBarDescription,
  ResponsiveActionBarGroup,
  ResponsiveActionBarInput,
  ResponsiveActionBarLink,
  ResponsiveActionBarOverflow,
  ResponsiveActionBarOverflowCheckboxItem,
  ResponsiveActionBarOverflowContent,
  ResponsiveActionBarOverflowGroup,
  ResponsiveActionBarOverflowItem,
  ResponsiveActionBarOverflowLabel,
  ResponsiveActionBarOverflowRadioGroup,
  ResponsiveActionBarOverflowRadioItem,
  ResponsiveActionBarOverflowSeparator,
  ResponsiveActionBarOverflowShortcut,
  ResponsiveActionBarOverflowSub,
  ResponsiveActionBarOverflowSubContent,
  ResponsiveActionBarOverflowSubTrigger,
  ResponsiveActionBarOverflowTitle,
  ResponsiveActionBarOverflowTrigger,
  ResponsiveActionBarSelection,
  ResponsiveActionBarSeparator,
  ResponsiveActionBarTitle,
  type ResponsiveActionBarChangeEventDetails,
} from "@/components/ui/responsive-action-bar"
import {
  ResponsiveAlertDialog,
  ResponsiveAlertDialogAction,
  ResponsiveAlertDialogCancel,
  ResponsiveAlertDialogContent,
  ResponsiveAlertDialogDescription,
  ResponsiveAlertDialogFooter,
  ResponsiveAlertDialogHeader,
  ResponsiveAlertDialogTitle,
  ResponsiveAlertDialogTrigger,
} from "@/components/ui/responsive-alert-dialog"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { TooltipProvider } from "@/components/ui/tooltip"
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

async function dispatchTouchDrag(
  element: HTMLElement,
  dx: number,
  dy: number,
): Promise<void> {
  const rect = element.getBoundingClientRect()
  const startX = Math.round(rect.left + rect.width / 2)
  const startY = Math.round(rect.top + Math.min(rect.height / 2, 32))

  const session = cdp()
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: startX, y: startY, id: 1 }],
  })

  const steps = 8
  for (let i = 1; i <= steps; i += 1) {
    const x = Math.round(startX + (dx * i) / steps)
    const y = Math.round(startY + (dy * i) / steps)
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x, y, id: 1 }],
    })
    await nextFrames(1)
  }

  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  })
  await nextFrames(3)
}

function isScrollUnlocked(): boolean {
  const bodyOverflow = getComputedStyle(document.body).overflow
  const htmlOverflow = getComputedStyle(document.documentElement).overflow
  return bodyOverflow !== "hidden" && htmlOverflow !== "hidden"
}

/**
 * Runs axe-core on document.body while disabling only the document-level
 * `region` best-practice rule (Base UI portals menus/dialogs directly under
 * `document.body`), keeping all WCAG/ARIA rules active.
 */
async function runActionBarAxe() {
  return runAxe(document.body, { rules: { region: { enabled: false } } })
}

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("ResponsiveActionBar in Playwright Chromium", () => {
  it("hydrates SSR renderToString markup cleanly with zero warnings on desktop and mobile", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    await page.viewport(1200, 800)
    const desktopElement = (
      <ResponsiveActionBar open>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarSelection>
            <ResponsiveActionBarCount>2 selected</ResponsiveActionBarCount>
            <ResponsiveActionBarClear />
          </ResponsiveActionBarSelection>
          <ResponsiveActionBarSeparator />
          <ResponsiveActionBarGroup>
            <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
            <ResponsiveActionBarOverflow>
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent>
                <ResponsiveActionBarOverflowItem>
                  Duplicate
                </ResponsiveActionBarOverflowItem>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarGroup>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>
    )

    const desktopContainer = document.createElement("div")
    desktopContainer.innerHTML = renderToString(desktopElement)
    document.body.appendChild(desktopContainer)
    const desktopRoot = hydrateRoot(desktopContainer, desktopElement)
    await nextFrames(3)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    await page.getByRole("button", { name: "More actions" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Duplicate" }))
      .toBeVisible()

    desktopRoot.unmount()
    desktopContainer.remove()

    await page.viewport(390, 844)
    const mobileElement = (
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveActionBar open>
          <ResponsiveActionBarContent>
            <ResponsiveActionBarSelection>
              <ResponsiveActionBarCount>2 selected</ResponsiveActionBarCount>
              <ResponsiveActionBarClear />
            </ResponsiveActionBarSelection>
            <ResponsiveActionBarOverflow>
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent>
                <ResponsiveActionBarOverflowItem>
                  Export
                </ResponsiveActionBarOverflowItem>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </ResponsiveProvider>
    )

    const mobileContainer = document.createElement("div")
    mobileContainer.innerHTML = renderToString(mobileElement)
    document.body.appendChild(mobileContainer)
    const mobileRoot = hydrateRoot(mobileContainer, mobileElement)
    await nextFrames(3)

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()

    mobileRoot.unmount()
    mobileContainer.remove()
  })

  it("enforces Toolbar.Root single-tab-stop arrow roving focus, skips Separator, isolates portaled Overflow items, and auto-flips Separator orientation", async () => {
    await page.viewport(1200, 800)

    const view = await render(
      <main>
        <ResponsiveActionBar open>
          <ResponsiveActionBarContent>
            <ResponsiveActionBarSelection>
              <ResponsiveActionBarCount>3 selected</ResponsiveActionBarCount>
              <ResponsiveActionBarClear />
            </ResponsiveActionBarSelection>
            <ResponsiveActionBarSeparator />
            <ResponsiveActionBarGroup>
              <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
              <ResponsiveActionBarAction>Tag</ResponsiveActionBarAction>
              <ResponsiveActionBarLink href="#export">
                Export
              </ResponsiveActionBarLink>
              <ResponsiveActionBarInput
                aria-label="Quick label"
                defaultValue=""
              />
              <ResponsiveActionBarOverflow defaultOpen>
                <ResponsiveActionBarOverflowTrigger />
                <ResponsiveActionBarOverflowContent>
                  <ResponsiveActionBarOverflowItem>
                    Overflow 1
                  </ResponsiveActionBarOverflowItem>
                  <ResponsiveActionBarOverflowItem>
                    Overflow 2
                  </ResponsiveActionBarOverflowItem>
                  <ResponsiveActionBarOverflowItem>
                    Overflow 3
                  </ResponsiveActionBarOverflowItem>
                  <ResponsiveActionBarOverflowItem>
                    Overflow 4
                  </ResponsiveActionBarOverflowItem>
                </ResponsiveActionBarOverflowContent>
              </ResponsiveActionBarOverflow>
            </ResponsiveActionBarGroup>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </main>,
    )

    const toolbar = document.querySelector<HTMLElement>('[role="toolbar"]')
    expect(toolbar).not.toBeNull()
    expect(toolbar?.getAttribute("aria-orientation")).toBe("horizontal")

    // Horizontal toolbar -> Separator auto-inverts to vertical
    const separator = document.querySelector<HTMLElement>(
      '[data-slot="responsive-action-bar-separator"]',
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
        '[data-slot="responsive-action-bar-action"], [data-slot="responsive-action-bar-clear"]',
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

    // Live region count exposes role="status"
    const countEl = document.querySelector<HTMLElement>(
      '[data-slot="responsive-action-bar-count"]',
    )
    expect(countEl?.getAttribute("role")).toBe("status")
    expect(countEl?.getAttribute("aria-live")).toBe("polite")
    expect(countEl?.className).toContain("tabular-nums")

    await view.unmount()

    // Right-edge Sheet -> vertical toolbar -> Separator auto-inverts to horizontal
    const verticalView = await render(
      <main>
        <ResponsiveActionBar
          open
          responsive={{ base: { surface: "sheet", edge: "right" } }}
        >
          <ResponsiveActionBarContent>
            <ResponsiveActionBarAction>One</ResponsiveActionBarAction>
            <ResponsiveActionBarSeparator />
            <ResponsiveActionBarAction>Two</ResponsiveActionBarAction>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </main>,
    )

    const verticalToolbar =
      document.querySelector<HTMLElement>('[role="toolbar"]')
    expect(verticalToolbar?.getAttribute("data-orientation")).toBe("vertical")
    const horizontalSeparator = document.querySelector<HTMLElement>(
      '[data-slot="responsive-action-bar-separator"]',
    )
    expect(horizontalSeparator?.getAttribute("data-orientation")).toBe(
      "horizontal",
    )

    await verticalView.unmount()
  })

  it("supports disabled Action with focusableWhenDisabled under inverted HybridTooltipTrigger and Action wrapping ResponsiveAlertDialogTrigger via render", async () => {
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
            <ResponsiveActionBar open>
              <ResponsiveActionBarContent>
                <ResponsiveActionBarClear />
                <HybridActionTooltip>
                  <HybridTooltipTrigger
                    render={
                      <ResponsiveActionBarAction disabled>
                        Locked Export
                      </ResponsiveActionBarAction>
                    }
                  />
                  <HybridTooltipContent>
                    Select an unlocked item to export
                  </HybridTooltipContent>
                </HybridActionTooltip>

                <ResponsiveAlertDialog>
                  <ResponsiveActionBarAction
                    variant="destructive"
                    disabled={deleteDisabled}
                    render={<ResponsiveAlertDialogTrigger />}
                  >
                    Delete Selected
                  </ResponsiveActionBarAction>
                  <ResponsiveAlertDialogContent>
                    <ResponsiveAlertDialogHeader>
                      <ResponsiveAlertDialogTitle>
                        Confirm bulk delete
                      </ResponsiveAlertDialogTitle>
                      <ResponsiveAlertDialogDescription>
                        This permanently removes the selected rows.
                      </ResponsiveAlertDialogDescription>
                    </ResponsiveAlertDialogHeader>
                    <ResponsiveAlertDialogFooter>
                      <ResponsiveAlertDialogCancel>
                        Cancel
                      </ResponsiveAlertDialogCancel>
                      <ResponsiveAlertDialogAction onClick={onDeleteConfirmed}>
                        Confirm Delete
                      </ResponsiveAlertDialogAction>
                    </ResponsiveAlertDialogFooter>
                  </ResponsiveAlertDialogContent>
                </ResponsiveAlertDialog>
              </ResponsiveActionBarContent>
            </ResponsiveActionBar>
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

    // ArrowRight continues to Delete Selected (Action wrapping ResponsiveAlertDialogTrigger)
    await userEvent.keyboard("{ArrowRight}")
    expect(document.activeElement).toBe(deleteBtn)

    // Clicking Delete Selected opens ResponsiveAlertDialog
    await page.getByRole("button", { name: "Delete Selected" }).click()
    await expect
      .element(page.getByRole("alertdialog", { name: "Confirm bulk delete" }))
      .toBeVisible()
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect
      .poll(() => document.querySelector('[role="alertdialog"]'))
      .toBeNull()

    // Disabling Action forwards disabled to wrapped ResponsiveAlertDialogTrigger
    await page.getByRole("button", { name: "Toggle delete disabled" }).click()
    await expect
      .poll(() => deleteBtn.getAttribute("aria-disabled"))
      .toBe("true")

    await view.unmount()
  })

  it("keeps background rows interactive, preserves focus on Row 1, omits Sheet backdrop via ResponsiveNonModalSheetContent, unlocks scroll, and honors cancelable Clear/Escape/swipe on non-modal Drawer and Sheet", async () => {
    const reasons: string[] = []
    let cancelNext = false

    function NonModalTableFixture({
      responsive,
    }: {
      readonly responsive:
        | "md"
        | {
            readonly base: {
              readonly surface: "sheet"
              readonly edge: "bottom"
            }
          }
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
        details: ResponsiveActionBarChangeEventDetails,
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
          <ResponsiveActionBar
            responsive={responsive}
            open={selected.length > 0}
            onOpenChange={handleOpenChange}
          >
            <ResponsiveActionBarContent>
              <ResponsiveActionBarSelection>
                <ResponsiveActionBarCount>
                  {selected.length} selected
                </ResponsiveActionBarCount>
                <ResponsiveActionBarClear />
              </ResponsiveActionBarSelection>
              <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
            </ResponsiveActionBarContent>
          </ResponsiveActionBar>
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
    await expect.element(page.getByText("3 selected")).toBeVisible()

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
    await dispatchTouchDrag(drawerPopup!, 0, 260)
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
      <NonModalTableFixture
        responsive={{ base: { surface: "sheet", edge: "bottom" } }}
      />,
    )

    const sheetRow1 = page
      .getByRole("checkbox", { name: "Row 1" })
      .element() as HTMLInputElement
    sheetRow1.focus()
    await page.getByRole("checkbox", { name: "Row 1" }).click()

    await expect
      .element(page.getByRole("dialog", { name: "Selection actions" }))
      .toHaveAttribute("data-surface", "sheet")

    // Zero SheetOverlay backdrop -> Rows 2 & 3 stay clickable, scroll unlocked, Row 1 keeps focus
    expect(document.querySelector('[data-slot="sheet-overlay"]')).toBeNull()
    expect(document.activeElement).toBe(sheetRow1)
    expect(isScrollUnlocked()).toBe(true)

    await page.getByRole("checkbox", { name: "Row 2" }).click()
    await page.getByRole("checkbox", { name: "Row 3" }).click()
    await expect.element(page.getByText("3 selected")).toBeVisible()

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

  it("adapts Overflow across < md modal Drawer Action Sheet (>=44px rows, Sub, layered Escape), Sheet single-level Escape/CloseWatcher pop, >= md DropdownMenu side='top', and scoped bar Escape", async () => {
    const barDismissReasons: string[] = []

    function OverflowFixture({
      overflowResponsive,
    }: {
      readonly overflowResponsive?:
        | undefined
        | {
            readonly base: { readonly surface: "sheet"; readonly edge: "right" }
          }
    }) {
      const [barOpen, setBarOpen] = useState(true)
      const [notify, setNotify] = useState(false)
      const [priority, setPriority] = useState("normal")

      return (
        <main>
          <input type="text" aria-label="Page search" />
          <ResponsiveActionBar
            open={barOpen}
            onOpenChange={(nextOpen, details) => {
              if (!nextOpen) {
                barDismissReasons.push(details.reason)
                setBarOpen(false)
              }
            }}
          >
            <ResponsiveActionBarContent>
              <ResponsiveActionBarSelection>
                <ResponsiveActionBarCount>2 selected</ResponsiveActionBarCount>
                <ResponsiveActionBarClear />
              </ResponsiveActionBarSelection>
              <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
              <ResponsiveActionBarOverflow responsive={overflowResponsive}>
                <ResponsiveActionBarOverflowTrigger />
                <ResponsiveActionBarOverflowContent>
                  <ResponsiveActionBarOverflowTitle>
                    More Bulk Actions
                  </ResponsiveActionBarOverflowTitle>
                  <ResponsiveActionBarOverflowGroup>
                    <ResponsiveActionBarOverflowLabel>
                      Options
                    </ResponsiveActionBarOverflowLabel>
                    <ResponsiveActionBarOverflowCheckboxItem
                      checked={notify}
                      onCheckedChange={(checked) => setNotify(checked)}
                    >
                      Notify owners
                    </ResponsiveActionBarOverflowCheckboxItem>
                    <ResponsiveActionBarOverflowItem>
                      Export CSV
                      <ResponsiveActionBarOverflowShortcut>
                        ⌘E
                      </ResponsiveActionBarOverflowShortcut>
                    </ResponsiveActionBarOverflowItem>
                  </ResponsiveActionBarOverflowGroup>
                  <ResponsiveActionBarOverflowSeparator />
                  <ResponsiveActionBarOverflowRadioGroup
                    value={priority}
                    onValueChange={(next) => setPriority(next)}
                  >
                    <ResponsiveActionBarOverflowRadioItem value="normal">
                      Normal priority
                    </ResponsiveActionBarOverflowRadioItem>
                    <ResponsiveActionBarOverflowRadioItem value="high">
                      High priority
                    </ResponsiveActionBarOverflowRadioItem>
                  </ResponsiveActionBarOverflowRadioGroup>
                  <ResponsiveActionBarOverflowSeparator />
                  <ResponsiveActionBarOverflowSub>
                    <ResponsiveActionBarOverflowSubTrigger>
                      Move to
                    </ResponsiveActionBarOverflowSubTrigger>
                    <ResponsiveActionBarOverflowSubContent>
                      <ResponsiveActionBarOverflowItem>
                        Archive Folder
                      </ResponsiveActionBarOverflowItem>
                    </ResponsiveActionBarOverflowSubContent>
                  </ResponsiveActionBarOverflowSub>
                </ResponsiveActionBarOverflowContent>
              </ResponsiveActionBarOverflow>
            </ResponsiveActionBarContent>
          </ResponsiveActionBar>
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

    // First Escape pops nested Sub Drawer only
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(
        () => document.querySelectorAll('[data-slot="drawer-popup"]').length,
      )
      .toBe(1)
    await expect.element(page.getByRole("toolbar")).toBeVisible()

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
      <OverflowFixture
        overflowResponsive={{ base: { surface: "sheet", edge: "right" } }}
      />,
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
      '[data-slot="action-sheet-drilldown"]',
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

  it("inherits outer Drawer Edge Direction in nested Overflow Drawer, attaches vertical snapPoints padding directly to DrawerContent (including negated top edge), strips horizontal snapPoints with dev warning, tracks visualViewport without extra renders, resets open Overflow on live resize, and passes axe-core across all 3 Surfaces", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // 1. Nested Overflow Drawer inherits outer Drawer Edge Direction ("top") + vertical top snapPoints direct padding
    await page.viewport(390, 844)
    const nestedTopView = await render(
      <main>
        <ResponsiveActionBar
          open
          responsive={{ base: { surface: "drawer", edge: "top" } }}
          drawerProps={{ snapPoints: ["96px", 0.5] }}
        >
          <ResponsiveActionBarContent>
            <ResponsiveActionBarTitle>
              Top Bulk Actions
            </ResponsiveActionBarTitle>
            <ResponsiveActionBarDescription>
              Bulk controls anchored to top.
            </ResponsiveActionBarDescription>
            <ResponsiveActionBarSelection>
              <ResponsiveActionBarCount>4 selected</ResponsiveActionBarCount>
              <ResponsiveActionBarClear />
            </ResponsiveActionBarSelection>
            <ResponsiveActionBarOverflow>
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent>
                <ResponsiveActionBarOverflowTitle>
                  Nested Overflow
                </ResponsiveActionBarOverflowTitle>
                <ResponsiveActionBarOverflowItem>
                  Duplicate
                </ResponsiveActionBarOverflowItem>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </main>,
    )

    const outerPopup = document.querySelector<HTMLElement>(
      '[data-slot="drawer-popup"]',
    )
    expect(outerPopup).not.toBeNull()
    expect(outerPopup?.getAttribute("data-edge")).toBe("top")
    expect(outerPopup?.hasAttribute("data-snap-points")).toBe(true)
    // Dynamic snap-point negated padding-top attached directly to DrawerContent (Drawer.Popup)
    expect(outerPopup?.className).toContain(
      "data-[edge=top]:data-snap-points:pt-[max(0px,calc(-1*var(--drawer-snap-point-offset,0px)-var(--drawer-swipe-movement-y,0px)))]",
    )
    expect(outerPopup?.className).toContain(
      "data-[edge=bottom]:data-snap-points:pb-[max(0px,calc(var(--drawer-snap-point-offset,0px)+var(--drawer-swipe-movement-y,0px)))]",
    )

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
    const drawerAxe = await runActionBarAxe()
    expect(drawerAxe.violations).toEqual([])

    await nestedTopView.unmount()

    // 2. Horizontal Drawer snapPoints stripped + one-time dev warning
    const horizView = await render(
      <main>
        <ResponsiveActionBar
          open
          responsive={{ base: { surface: "drawer", edge: "right" } }}
          drawerProps={{ snapPoints: ["120px", 0.5] }}
        >
          <ResponsiveActionBarContent>
            <ResponsiveActionBarAction>Inspect</ResponsiveActionBarAction>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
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
          <ResponsiveActionBar open>
            <ResponsiveActionBarContent position="fixed" anchor="bottom">
              <ResponsiveActionBarSelection>
                <ResponsiveActionBarCount>2 selected</ResponsiveActionBarCount>
                <ResponsiveActionBarClear />
              </ResponsiveActionBarSelection>
              <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
            </ResponsiveActionBarContent>
          </ResponsiveActionBar>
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
        '[data-slot="responsive-action-bar-content"]',
      )
      expect(barEl).not.toBeNull()
      expect(barEl?.hasAttribute("data-keyboard-open")).toBe(false)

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
      const barAxe = await runActionBarAxe()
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
        <ResponsiveActionBar
          defaultOpen
          responsive={{
            base: "drawer",
            sm: { surface: "sheet", edge: "bottom" },
            lg: "bar",
          }}
        >
          <ResponsiveActionBarContent>
            <ResponsiveActionBarTitle>Bulk Actions</ResponsiveActionBarTitle>
            <ResponsiveActionBarSelection>
              <ResponsiveActionBarCount>2 selected</ResponsiveActionBarCount>
              <ResponsiveActionBarClear />
            </ResponsiveActionBarSelection>
            <ResponsiveActionBarOverflow>
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent>
                <ResponsiveActionBarOverflowItem>
                  Duplicate
                </ResponsiveActionBarOverflowItem>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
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
    const sheetAxe = await runActionBarAxe()
    expect(sheetAxe.violations).toEqual([])

    // Resize to lg (1200px -> bar): outer uncontrolled open survives
    await page.viewport(1200, 800)
    await expect
      .element(page.getByRole("toolbar"))
      .toHaveAttribute("data-surface", "bar")

    await resizeView.unmount()
  })

  it("renders ResponsiveActionBarDemo cleanly and supports list selection, disabled Delete, Overflow Sub, and Drawer/Sheet presets", async () => {
    await page.viewport(1200, 800)
    const demoView = await render(
      <main className="p-4">
        <ResponsiveActionBarDemo />
      </main>,
    )

    // Starts with 2 selected -> bar visible
    await expect.element(page.getByText("2 selected")).toBeVisible()
    const deleteBtn = page.getByRole("button", { name: "Delete" })
    await expect.element(deleteBtn).not.toHaveAttribute("aria-disabled", "true")

    // Selecting locked row disables Delete while keeping it focusable
    const lockedRowButton = page.getByRole("button", {
      name: "Select Billing Migration",
    })
    await lockedRowButton.click()
    await expect
      .element(page.getByRole("button", { name: "Deselect Billing Migration" }))
      .toBeVisible()
    await expect.element(page.getByText("3 selected")).toBeVisible()
    await expect.element(deleteBtn).toHaveAttribute("aria-disabled", "true")

    // Switch to Non-Modal Drawer preset at mobile viewport
    await page.getByRole("button", { name: "Non-Modal Drawer" }).click()
    await page.viewport(390, 844)
    await expect
      .element(page.getByRole("dialog", { name: "Bulk Actions" }))
      .toHaveAttribute("data-surface", "drawer")

    // Open Overflow Action Sheet with nested Sub
    await page.getByRole("button", { name: "More actions" }).click()
    await page.getByRole("menuitem", { name: "Move to folder" }).click()
    await page.getByRole("menuitem", { name: "Q1 Review" }).click()
    await expect
      .element(page.getByText(/Moved 3 document\(s\) to Q1 Review/))
      .toBeVisible()

    const demoAxe = await runActionBarAxe()
    expect(demoAxe.violations).toEqual([])

    await demoView.unmount()
  })

  it("keeps OverflowShortcut visible on dropdown under hybrid pointer/any-hover:hover and hides only under any-hover:none", async () => {
    const session = cdp()
    await page.viewport(1200, 800)
    const view = await render(
      <main className="p-8">
        <ResponsiveActionBar defaultOpen>
          <ResponsiveActionBarContent>
            <ResponsiveActionBarSelection>
              <ResponsiveActionBarCount>2 selected</ResponsiveActionBarCount>
            </ResponsiveActionBarSelection>
            <ResponsiveActionBarOverflow defaultOpen>
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent>
                <ResponsiveActionBarOverflowItem>
                  Duplicate
                  <ResponsiveActionBarOverflowShortcut data-testid="overflow-shortcut">
                    ⌘D
                  </ResponsiveActionBarOverflowShortcut>
                </ResponsiveActionBarOverflowItem>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </main>,
    )

    try {
      const shortcut = page.getByTestId("overflow-shortcut")
      await expect.element(shortcut).toBeVisible()
      expect(
        shortcut
          .element()
          .classList.contains("[@media(any-hover:none)]:hidden"),
      ).toBe(true)
      expect(
        shortcut.element().classList.contains("pointer-coarse:hidden"),
      ).toBe(false)

      // Hybrid hardware (touch + hover capability -> any-hover: hover): stays visible
      await session.send("Emulation.setEmitTouchEventsForMouse", {
        enabled: true,
        configuration: "desktop",
      })
      await nextFrames(2)
      expect(window.matchMedia("(any-hover: hover)").matches).toBe(true)
      expect(getComputedStyle(shortcut.element()).display).not.toBe("none")

      // Pure touch hardware (pointer: coarse + any-hover: none): hidden via CSS
      await session.send("Emulation.setEmitTouchEventsForMouse", {
        enabled: false,
      })
      await session.send("Emulation.setDeviceMetricsOverride", {
        width: 1200,
        height: 800,
        deviceScaleFactor: 2,
        mobile: true,
      })
      await session.send("Emulation.setTouchEmulationEnabled", {
        enabled: true,
        maxTouchPoints: 5,
      })
      await nextFrames(2)
      expect(window.matchMedia("(pointer: coarse)").matches).toBe(true)
      expect(window.matchMedia("(any-hover: none)").matches).toBe(true)
      expect(getComputedStyle(shortcut.element()).display).toBe("none")
    } finally {
      await resetEmulation()
      await view.unmount()
    }
  })
})
