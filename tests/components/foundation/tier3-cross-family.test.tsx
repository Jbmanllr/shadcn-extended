import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  HybridActionTooltip,
  HybridTooltipContent,
  HybridTooltipProvider,
  HybridTooltipTrigger,
} from "../../../registry/base/ui/overlays/hybrid-tooltip"
import {
  ResponsiveActionBar,
  ResponsiveActionBarAction,
  ResponsiveActionBarContent,
  ResponsiveActionBarCount,
  ResponsiveActionBarGroup,
  ResponsiveActionBarSelection,
  ResponsiveActionBarSeparator,
  ResponsiveActionBarTitle,
} from "../../../registry/base/ui/navigation/responsive-action-bar"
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
} from "../../../registry/base/ui/overlays/responsive-alert-dialog"
import { ResponsiveProvider } from "../../../registry/base/ui/foundation/responsive-provider"
import { runAxe } from "../../setup/axe"

/**
 * Base UI portals Tooltip positioners directly under `document.body` (outside
 * `<main>`). Disable axe's `region` best-practice rule while a Tooltip portal
 * is open, keeping all WCAG/ARIA rules active (matching `hybrid-tooltip.test.tsx`
 * and `responsive-action-bar.test.tsx`).
 */
async function runTooltipPortalAxe() {
  return runAxe(document.body, { rules: { region: { enabled: false } } })
}

async function waitForSettledOpacity(selector: string) {
  await expect
    .poll(() => {
      const el = document.querySelector<HTMLElement>(selector)
      return el ? getComputedStyle(el).opacity : null
    })
    .toBe("1")
}

async function waitForNoEndingOverlays() {
  await expect
    .poll(() => document.querySelector("[data-ending-style]"))
    .toBeNull()
}

afterEach(() => {
  vi.restoreAllMocks()
})

function CrossFamilyCompositionFixture({
  inputCapability = "fine",
  onDeleted,
  onDisabledClick,
}: {
  readonly inputCapability?: "fine" | "coarse"
  readonly onDeleted?: () => void
  readonly onDisabledClick?: () => void
}) {
  const [alertOpen, setAlertOpen] = useState(false)
  const [status, setStatus] = useState("2 items selected")

  return (
    <ResponsiveProvider inputCapability={inputCapability}>
      <HybridTooltipProvider delay={0} closeDelay={0}>
        <main className="p-6">
          <h1 className="text-lg font-semibold">Cross-family composition</h1>
          <p data-testid="cross-family-status">{status}</p>

          <ResponsiveAlertDialog
            open={alertOpen}
            onOpenChange={setAlertOpen}
            responsive={{
              base: { surface: "drawer", edge: "bottom" },
              md: "alert-dialog",
            }}
          >
            <ResponsiveActionBar open={true}>
              <ResponsiveActionBarContent position="sticky" anchor="bottom">
                <ResponsiveActionBarTitle>
                  Bulk Selection Actions
                </ResponsiveActionBarTitle>
                <ResponsiveActionBarSelection>
                  <ResponsiveActionBarCount>
                    2 selected
                  </ResponsiveActionBarCount>
                </ResponsiveActionBarSelection>
                <ResponsiveActionBarSeparator />
                <ResponsiveActionBarGroup>
                  <ResponsiveActionBarAction
                    onClick={() => setStatus("Archived 2 items")}
                  >
                    Archive
                  </ResponsiveActionBarAction>

                  {/* Inverted HybridTooltipTrigger wrapping a disabled ResponsiveActionBarAction (focusableWhenDisabled) */}
                  <HybridActionTooltip>
                    <HybridTooltipTrigger
                      render={
                        <ResponsiveActionBarAction
                          disabled
                          onClick={onDisabledClick}
                        />
                      }
                    >
                      Purge locked
                    </HybridTooltipTrigger>
                    <HybridTooltipContent>
                      Unlock protected items before purging.
                    </HybridTooltipContent>
                  </HybridActionTooltip>

                  {/* ResponsiveActionBarAction composing ResponsiveAlertDialogTrigger via render */}
                  <ResponsiveActionBarAction
                    variant="outline"
                    render={<ResponsiveAlertDialogTrigger />}
                  >
                    Delete selected
                  </ResponsiveActionBarAction>

                  <ResponsiveActionBarAction
                    onClick={() => setStatus("Exported 2 items")}
                  >
                    Export
                  </ResponsiveActionBarAction>
                </ResponsiveActionBarGroup>
              </ResponsiveActionBarContent>
            </ResponsiveActionBar>

            <ResponsiveAlertDialogContent>
              <ResponsiveAlertDialogHeader>
                <ResponsiveAlertDialogTitle>
                  Delete selected items?
                </ResponsiveAlertDialogTitle>
                <ResponsiveAlertDialogDescription>
                  This action permanently deletes the 2 selected items.
                </ResponsiveAlertDialogDescription>
              </ResponsiveAlertDialogHeader>
              <ResponsiveAlertDialogFooter>
                <ResponsiveAlertDialogCancel>
                  Cancel
                </ResponsiveAlertDialogCancel>
                <ResponsiveAlertDialogAction
                  onClick={() => {
                    onDeleted?.()
                    setStatus("Deleted 2 items")
                    setAlertOpen(false)
                  }}
                >
                  Confirm delete
                </ResponsiveAlertDialogAction>
              </ResponsiveAlertDialogFooter>
            </ResponsiveAlertDialogContent>
          </ResponsiveAlertDialog>
        </main>
      </HybridTooltipProvider>
    </ResponsiveProvider>
  )
}

describe("Tier 3 cross-family composition", () => {
  it("preserves toolbar roving focus and opens fine Tooltip on inverted HybridTooltipTrigger wrapping a disabled ResponsiveActionBarAction", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    const consoleWarnSpy = vi
      .spyOn(console, "warn")
      .mockImplementation(() => {})
    const onDisabledClick = vi.fn()

    await page.viewport(1280, 900)
    const view = await render(
      <CrossFamilyCompositionFixture
        inputCapability="fine"
        onDisabledClick={onDisabledClick}
      />,
    )

    try {
      const archiveBtn = page.getByRole("button", { name: "Archive" })
      const purgeBtn = page.getByRole("button", { name: "Purge locked" })
      const deleteBtn = page.getByRole("button", { name: "Delete selected" })
      const exportBtn = page.getByRole("button", { name: "Export" })

      await expect.element(purgeBtn).toHaveAttribute("aria-disabled", "true")

      // Roving focus traverses Archive -> Purge locked (focusableWhenDisabled) -> Delete selected -> Export and back.
      ;(archiveBtn.element() as HTMLButtonElement).focus()
      await expect.element(archiveBtn).toHaveFocus()

      await userEvent.keyboard("{ArrowRight}")
      await expect.element(purgeBtn).toHaveFocus()
      await expect
        .element(page.getByText("Unlock protected items before purging."))
        .toBeVisible()
      await waitForSettledOpacity('[data-slot="tooltip-content"]')
      await expect
        .poll(() =>
          document
            .querySelector('[data-slot="tooltip-content"]')
            ?.getAttribute("data-surface"),
        )
        .toBe("tooltip")

      const tooltipAxe = await runTooltipPortalAxe()
      expect(tooltipAxe.violations).toEqual([])

      await userEvent.keyboard("{ArrowRight}")
      await expect.element(deleteBtn).toHaveFocus()

      await userEvent.keyboard("{ArrowRight}")
      await expect.element(exportBtn).toHaveFocus()

      await userEvent.keyboard("{ArrowLeft}")
      await expect.element(deleteBtn).toHaveFocus()

      await userEvent.keyboard("{ArrowLeft}")
      await expect.element(purgeBtn).toHaveFocus()

      // Clicking the disabled action never triggers onClick.
      await purgeBtn.click({ force: true })
      expect(onDisabledClick).not.toHaveBeenCalled()
      expect(consoleErrorSpy).not.toHaveBeenCalled()
      expect(consoleWarnSpy).not.toHaveBeenCalled()
    } finally {
      await view.unmount()
    }
  })

  it("keeps disabled ResponsiveActionBarAction inert and roving focus intact under coarse Input Capability", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    const consoleWarnSpy = vi
      .spyOn(console, "warn")
      .mockImplementation(() => {})
    const onDisabledClick = vi.fn()

    await page.viewport(1280, 900)
    const view = await render(
      <CrossFamilyCompositionFixture
        inputCapability="coarse"
        onDisabledClick={onDisabledClick}
      />,
    )

    try {
      const archiveBtn = page.getByRole("button", { name: "Archive" })
      const purgeBtn = page.getByRole("button", { name: "Purge locked" })
      const deleteBtn = page.getByRole("button", { name: "Delete selected" })

      await expect.element(purgeBtn).toHaveAttribute("aria-disabled", "true")
      expect(
        (purgeBtn.element() as HTMLButtonElement).hasAttribute("disabled"),
      ).toBe(false)

      // Tapping the disabled action does not fire onClick or hijack with a Popover.
      await purgeBtn.click({ force: true })
      expect(onDisabledClick).not.toHaveBeenCalled()
      expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
      await waitForNoEndingOverlays()
      if (document.querySelector('[data-slot="tooltip-content"]') !== null) {
        await waitForSettledOpacity('[data-slot="tooltip-content"]')
      }

      const coarseAxe = await runTooltipPortalAxe()
      expect(coarseAxe.violations).toEqual([])

      // Roving focus remains intact on coarse pointers.
      ;(archiveBtn.element() as HTMLButtonElement).focus()
      await userEvent.keyboard("{ArrowRight}")
      await expect.element(purgeBtn).toHaveFocus()
      await userEvent.keyboard("{ArrowRight}")
      await expect.element(deleteBtn).toHaveFocus()

      expect(consoleErrorSpy).not.toHaveBeenCalled()
      expect(consoleWarnSpy).not.toHaveBeenCalled()
    } finally {
      await view.unmount()
    }
  })

  it("composes ResponsiveActionBarAction with ResponsiveAlertDialogTrigger across desktop AlertDialog and mobile Drawer with focus restoration and zero axe violations", async () => {
    const consoleErrorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => {})
    const onDeleted = vi.fn()

    await page.viewport(1280, 900)
    const view = await render(
      <CrossFamilyCompositionFixture
        inputCapability="fine"
        onDeleted={onDeleted}
      />,
    )

    try {
      const deleteBtn = page.getByRole("button", { name: "Delete selected" })
      const exportBtn = page.getByRole("button", { name: "Export" })

      // Open on desktop -> locked AlertDialog Native Surface with Cancel initialFocus.
      await deleteBtn.click()
      const desktopAlert = page.getByRole("alertdialog", {
        name: "Delete selected items?",
      })
      await expect.element(desktopAlert).toBeVisible()
      await expect
        .element(desktopAlert)
        .toHaveAttribute("data-surface", "alert-dialog")
      await expect
        .element(page.getByRole("button", { name: "Cancel" }))
        .toHaveFocus()
      await waitForSettledOpacity('[data-slot="alert-dialog-content"]')
      await waitForNoEndingOverlays()

      const desktopAxe = await runAxe(document.body)
      expect(desktopAxe.violations).toEqual([])

      // Cancel restores focus to the toolbar button and preserves roving focus.
      await page.getByRole("button", { name: "Cancel" }).click()
      await expect.element(desktopAlert).not.toBeInTheDocument()
      await expect.element(deleteBtn).toHaveFocus()
      await userEvent.keyboard("{ArrowRight}")
      await expect.element(exportBtn).toHaveFocus()

      // Resize to mobile -> locked bottom Drawer with swipe-ignore and zero axe violations.
      await page.viewport(390, 844)
      await deleteBtn.click()
      const mobileAlert = page.getByRole("alertdialog", {
        name: "Delete selected items?",
      })
      await expect.element(mobileAlert).toBeVisible()
      await expect
        .element(mobileAlert)
        .toHaveAttribute("data-surface", "drawer")
      await expect
        .element(mobileAlert)
        .toHaveAttribute("data-base-ui-swipe-ignore", "")
      await waitForSettledOpacity('[data-slot="drawer-popup"]')

      const mobileAxe = await runAxe(document.body)
      expect(mobileAxe.violations).toEqual([])

      await page.getByRole("button", { name: "Confirm delete" }).click()
      await expect.element(mobileAlert).not.toBeInTheDocument()
      expect(onDeleted).toHaveBeenCalledTimes(1)
      await expect
        .element(page.getByTestId("cross-family-status"))
        .toHaveTextContent("Deleted 2 items")

      expect(consoleErrorSpy).not.toHaveBeenCalled()
    } finally {
      await view.unmount()
    }
  })
})
