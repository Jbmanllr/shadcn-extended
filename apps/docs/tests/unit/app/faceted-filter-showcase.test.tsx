// @vitest-environment jsdom
import { act, createElement } from "react"
import { describe, expect, it, vi } from "vitest"

import { createTestRoot } from "../../../../../tests/setup/react-client"
import { FacetedFilterShowcase } from "../../../src/playgrounds/faceted-filter-showcase"

function findOpenDialog(titleFragment: string): Element | undefined {
  return Array.from(
    document.querySelectorAll('[role="dialog"], [data-slot="popover-content"]'),
  ).find((el) => el.textContent?.includes(titleFragment))
}

function findDialogButton(
  dialog: Element,
  label: string,
): HTMLButtonElement | undefined {
  return Array.from(dialog.querySelectorAll("button")).find(
    (button) => button.textContent?.trim() === label,
  )
}

describe("FacetedFilterShowcase staged equality", () => {
  it("disables Apply when StagedBoundsAdaptiveFilter draft returns to committed values via Clear then Reset", async ({
    onTestFinished,
  }) => {
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
    })

    await root.render(createElement(FacetedFilterShowcase))

    const stagedModeButton = Array.from(
      root.container.querySelectorAll("button"),
    ).find((button) => button.textContent?.includes("Staged (useStagedValue)"))
    expect(stagedModeButton).toBeDefined()
    await act(async () => {
      stagedModeButton!.click()
    })

    const triggerButton = Array.from(
      root.container.querySelectorAll("button"),
    ).find((button) => button.textContent?.includes("Regions (Staged)"))
    expect(triggerButton).toBeDefined()
    await act(async () => {
      triggerButton!.click()
    })

    const dialog = findOpenDialog("Select Regions (Staged)")
    expect(dialog).toBeDefined()
    const applyButton = findDialogButton(dialog!, "Apply")
    expect(applyButton).toBeDefined()
    expect(applyButton!.disabled).toBe(true)

    const clearButton = findDialogButton(dialog!, "Clear")
    expect(clearButton).toBeDefined()
    await act(async () => {
      clearButton!.click()
    })

    const resetButton = findDialogButton(dialog!, "Reset")
    expect(resetButton).toBeDefined()
    await act(async () => {
      resetButton!.click()
    })

    expect(findDialogButton(dialog!, "Apply")?.disabled).toBe(true)
  })

  it("disables Apply in VirtualizationShowcase when toggling an option on and back off restores committed values", async ({
    onTestFinished,
  }) => {
    const heightSpy = vi
      .spyOn(HTMLElement.prototype, "clientHeight", "get")
      .mockReturnValue(256)
    const widthSpy = vi
      .spyOn(HTMLElement.prototype, "clientWidth", "get")
      .mockReturnValue(320)
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
      heightSpy.mockRestore()
      widthSpy.mockRestore()
    })

    await root.render(createElement(FacetedFilterShowcase))

    const triggerButton = Array.from(
      root.container.querySelectorAll("button"),
    ).find((button) => button.textContent?.includes("Virtual (Responsive)"))
    expect(triggerButton).toBeDefined()
    await act(async () => {
      triggerButton!.click()
    })

    const dialog = findOpenDialog("Responsive Virtualized List")
    expect(dialog).toBeDefined()
    const applyButton = findDialogButton(dialog!, "Apply")
    expect(applyButton).toBeDefined()
    expect(applyButton!.disabled).toBe(true)

    const option = Array.from(
      dialog!.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((item) => item.textContent?.includes("Catalog Entry 0001"))
    expect(option).toBeDefined()

    // Selecting an item marks draft dirty (Apply enabled)
    await act(async () => {
      option!.click()
    })
    expect(findDialogButton(dialog!, "Apply")?.disabled).toBe(false)

    // Deselecting it again restores committed values (Apply disabled again)
    await act(async () => {
      option!.click()
    })
    expect(findDialogButton(dialog!, "Apply")?.disabled).toBe(true)
  })
})
