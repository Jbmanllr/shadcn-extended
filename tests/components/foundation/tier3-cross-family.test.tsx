import { useState, type ReactElement } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { Adaptive } from "@/components/ui/adaptive"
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import {
  AlertDrawer,
  AlertDrawerAction,
  AlertDrawerCancel,
  AlertDrawerContent,
  AlertDrawerDescription,
  AlertDrawerFooter,
  AlertDrawerHeader,
  AlertDrawerTitle,
  AlertDrawerTrigger,
} from "@/components/ui/alert-drawer"
import { Button } from "@/components/ui/button"
import { ByInput } from "@/components/ui/by-input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { useAdaptiveOverlay } from "@/hooks/use-adaptive-overlay"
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

  const overlay = useAdaptiveOverlay({
    open: alertOpen,
    onOpenChange: setAlertOpen,
  })
  const { modal: _modal, ...alertRootProps } = overlay.getRootProps()
  const triggerProps = overlay.getTriggerProps()
  const contentProps = overlay.getContentProps()

  const handleConfirmDelete = () => {
    onDeleted?.()
    setStatus("Deleted 2 items")
    setAlertOpen(false)
  }

  const renderActionBar = (deleteTrigger: ReactElement) => (
    <AdaptiveActionBar open={true}>
      <AdaptiveActionBarContent position="sticky" anchor="bottom">
        <AdaptiveActionBarTitle>Bulk Selection Actions</AdaptiveActionBarTitle>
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

          {/* <ByInput> composes stock Tooltip on fine pointers while keeping the disabled action inert on coarse touch */}
          <ByInput
            fine={
              <Tooltip>
                <TooltipTrigger
                  render={
                    <AdaptiveActionBarAction
                      disabled
                      onClick={onDisabledClick}
                    />
                  }
                >
                  Purge locked
                </TooltipTrigger>
                <TooltipContent>
                  Unlock protected items before purging.
                </TooltipContent>
              </Tooltip>
            }
            coarse={
              <AdaptiveActionBarAction disabled onClick={onDisabledClick}>
                Purge locked
              </AdaptiveActionBarAction>
            }
          />

          {/* AdaptiveActionBarAction composing stock AlertDialogTrigger / AlertDrawerTrigger via render */}
          <AdaptiveActionBarAction variant="outline" render={deleteTrigger}>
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
  )

  return (
    <ResponsiveProvider inputCapability={inputCapability}>
      <TooltipProvider delay={0}>
        <main className="p-6">
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-semibold">Cross-family composition</h1>
            <ByInput
              fine={
                <Tooltip>
                  <TooltipTrigger
                    render={<Button variant="outline" size="sm" />}
                  >
                    Selection info
                  </TooltipTrigger>
                  <TooltipContent>
                    Protected rows require unlocking before deletion.
                  </TooltipContent>
                </Tooltip>
              }
              coarse={
                <Popover>
                  <PopoverTrigger
                    render={<Button variant="outline" size="sm" />}
                  >
                    Selection info
                  </PopoverTrigger>
                  <PopoverContent aria-label="Selection info">
                    Protected rows require unlocking before deletion.
                  </PopoverContent>
                </Popover>
              }
            />
          </div>
          <p data-testid="cross-family-status">{status}</p>

          <Adaptive
            overlay={overlay}
            base={
              <AlertDrawer {...alertRootProps} edge="bottom">
                {renderActionBar(<AlertDrawerTrigger {...triggerProps} />)}
                <AlertDrawerContent {...contentProps}>
                  <AlertDrawerHeader>
                    <AlertDrawerTitle>Delete selected items?</AlertDrawerTitle>
                    <AlertDrawerDescription>
                      This action permanently deletes the 2 selected items.
                    </AlertDrawerDescription>
                  </AlertDrawerHeader>
                  <AlertDrawerFooter>
                    <AlertDrawerCancel>Cancel</AlertDrawerCancel>
                    <AlertDrawerAction onClick={handleConfirmDelete}>
                      Confirm delete
                    </AlertDrawerAction>
                  </AlertDrawerFooter>
                </AlertDrawerContent>
              </AlertDrawer>
            }
            md={
              <AlertDialog {...alertRootProps}>
                {renderActionBar(<AlertDialogTrigger {...triggerProps} />)}
                <AlertDialogContent {...contentProps}>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete selected items?</AlertDialogTitle>
                    <AlertDialogDescription>
                      This action permanently deletes the 2 selected items.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleConfirmDelete}>
                      Confirm delete
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            }
          />
        </main>
      </TooltipProvider>
    </ResponsiveProvider>
  )
}

describe("Tier 3 cross-family composition", () => {
  it("preserves toolbar roving focus and opens fine Tooltip via ByInput wrapping a disabled AdaptiveActionBarAction", async () => {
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
      expect(
        document.querySelector('[data-slot="tooltip-content"]'),
      ).not.toBeNull()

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

  it("keeps disabled AdaptiveActionBarAction inert and opens ByInput Popover infotip under coarse Input Capability", async () => {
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

      // Dedicated ByInput infotip opens tap-friendly stock Popover on coarse pointers.
      await page.getByRole("button", { name: "Selection info" }).click()
      await expect
        .element(
          page.getByText("Protected rows require unlocking before deletion."),
        )
        .toBeVisible()
      await waitForSettledOpacity('[data-slot="popover-content"]')

      const coarseAxe = await runPortalAxe()
      expect(coarseAxe.violations).toEqual([])

      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => document.querySelector('[data-slot="popover-content"]'))
        .toBeNull()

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

  it("composes AdaptiveActionBarAction with Adaptive overlay AlertDialog and AlertDrawer with focus restoration and zero axe violations", async () => {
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

      // Open on desktop -> locked stock AlertDialog with Cancel initialFocus.
      await deleteBtn.click()
      const desktopAlert = page.getByRole("alertdialog", {
        name: "Delete selected items?",
      })
      await expect.element(desktopAlert).toBeVisible()
      await expect
        .element(desktopAlert)
        .toHaveAttribute("data-slot", "alert-dialog-content")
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

      // Resize to mobile -> locked bottom AlertDrawer with swipe-ignore and zero axe violations.
      await page.viewport(390, 844)
      await deleteBtn.click()
      const mobileAlert = page.getByRole("alertdialog", {
        name: "Delete selected items?",
      })
      await expect.element(mobileAlert).toBeVisible()
      await expect
        .element(mobileAlert)
        .toHaveAttribute("data-slot", "drawer-popup")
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
