import { useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import {
  HybridActionTooltip,
  HybridTooltipContent,
  HybridTooltipProvider,
  HybridTooltipTrigger,
} from "@/components/ui/hybrid-tooltip"
import {
  AdaptiveActionBar,
  AdaptiveActionBarAction,
  AdaptiveActionBarContent,
  AdaptiveActionBarCount,
  AdaptiveActionBarGroup,
  AdaptiveActionBarSelection,
  AdaptiveActionBarSeparator,
  AdaptiveActionBarTitle,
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
import { runAxe, runPortalAxe } from "../../setup/axe"
import {
  waitForNoEndingOverlays,
  waitForSettledOpacity,
} from "../../setup/browser-helpers"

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

          <AdaptiveAlertDialog
            open={alertOpen}
            onOpenChange={setAlertOpen}
            responsive={{
              base: "drawer-bottom",
              md: "alert-dialog",
            }}
          >
            <AdaptiveActionBar open={true}>
              <AdaptiveActionBarContent position="sticky" anchor="bottom">
                <AdaptiveActionBarTitle>
                  Bulk Selection Actions
                </AdaptiveActionBarTitle>
                <AdaptiveActionBarSelection>
                  <AdaptiveActionBarCount>2 selected</AdaptiveActionBarCount>
                </AdaptiveActionBarSelection>
                <AdaptiveActionBarSeparator />
                <AdaptiveActionBarGroup>
                  <AdaptiveActionBarAction
                    onClick={() => setStatus("Archived 2 items")}
                  >
                    Archive
                  </AdaptiveActionBarAction>

                  {/* Inverted HybridTooltipTrigger wrapping a disabled AdaptiveActionBarAction (focusableWhenDisabled) */}
                  <HybridActionTooltip>
                    <HybridTooltipTrigger
                      render={
                        <AdaptiveActionBarAction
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

                  {/* AdaptiveActionBarAction composing AdaptiveAlertDialogTrigger via render */}
                  <AdaptiveActionBarAction
                    variant="outline"
                    render={<AdaptiveAlertDialogTrigger />}
                  >
                    Delete selected
                  </AdaptiveActionBarAction>

                  <AdaptiveActionBarAction
                    onClick={() => setStatus("Exported 2 items")}
                  >
                    Export
                  </AdaptiveActionBarAction>
                </AdaptiveActionBarGroup>
              </AdaptiveActionBarContent>
            </AdaptiveActionBar>

            <AdaptiveAlertDialogContent>
              <AdaptiveAlertDialogHeader>
                <AdaptiveAlertDialogTitle>
                  Delete selected items?
                </AdaptiveAlertDialogTitle>
                <AdaptiveAlertDialogDescription>
                  This action permanently deletes the 2 selected items.
                </AdaptiveAlertDialogDescription>
              </AdaptiveAlertDialogHeader>
              <AdaptiveAlertDialogFooter>
                <AdaptiveAlertDialogCancel>Cancel</AdaptiveAlertDialogCancel>
                <AdaptiveAlertDialogAction
                  onClick={() => {
                    onDeleted?.()
                    setStatus("Deleted 2 items")
                    setAlertOpen(false)
                  }}
                >
                  Confirm delete
                </AdaptiveAlertDialogAction>
              </AdaptiveAlertDialogFooter>
            </AdaptiveAlertDialogContent>
          </AdaptiveAlertDialog>
        </main>
      </HybridTooltipProvider>
    </ResponsiveProvider>
  )
}

describe("Tier 3 cross-family composition", () => {
  it("preserves toolbar roving focus and opens fine Tooltip on inverted HybridTooltipTrigger wrapping a disabled AdaptiveActionBarAction", async () => {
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

      const tooltipAxe = await runPortalAxe()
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

  it("keeps disabled AdaptiveActionBarAction inert and roving focus intact under coarse Input Capability", async () => {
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

      const coarseAxe = await runPortalAxe()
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

  it("composes AdaptiveActionBarAction with AdaptiveAlertDialogTrigger across desktop AlertDialog and mobile Drawer with focus restoration and zero axe violations", async () => {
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
