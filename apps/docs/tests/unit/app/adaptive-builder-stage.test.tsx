// @vitest-environment jsdom
import { act } from "react"
import { assert, describe, expect, it, vi } from "vitest"

import { createTestRoot } from "../../../../../tests/setup/react-client"
import {
  createDefaultContent,
  resolveStudio,
  type AdaptiveBuilderConfig,
} from "../../../src/playgrounds/adaptive-builder/adaptive-builder-model"
import { AdaptiveBuilderStage } from "../../../src/playgrounds/adaptive-builder/adaptive-builder-stage"

function stubResizeObserver(): () => void {
  const original = globalThis.ResizeObserver
  if (typeof original === "undefined") {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  }
  return () => {
    if (typeof original === "undefined") {
      Reflect.deleteProperty(globalThis, "ResizeObserver")
    }
  }
}

describe("AdaptiveBuilderStage unsynced Preview regressions", () => {
  it("hides uncommitted temporal draft on the closed trigger when an unsynced staged native popup is dismissed without Apply", async ({
    onTestFinished,
  }) => {
    const restoreResizeObserver = stubResizeObserver()
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
      restoreResizeObserver()
    })

    const config: AdaptiveBuilderConfig = {
      content: createDefaultContent("time-picker"),
      surfaces: {
        base: { id: "popover", staged: true },
        md: { id: "drawer", staged: true },
      },
      includeOverlaySync: false,
    }

    await root.render(
      <AdaptiveBuilderStage
        studio={resolveStudio(config)}
        simulatedBreakpoint="base"
      />,
    )

    const trigger = root.container
      .querySelector('[data-slot="time-picker-value"]')
      ?.closest("button")
    assert.isNotNull(trigger)
    assert.isDefined(trigger)
    const committedText = trigger.textContent

    // Open the unsynced staged native popup
    await act(async () => {
      trigger.click()
    })
    const slots = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[role="option"]'),
    )
    const alternateSlot = slots.find(
      (slot) => slot.getAttribute("aria-selected") !== "true",
    )
    assert.isDefined(alternateSlot)

    // Select a different draft value without clicking Apply
    await act(async () => {
      alternateSlot.click()
    })
    expect(trigger.textContent).not.toBe(committedText)

    // Dismiss the popup without Apply (toggle trigger closed)
    await act(async () => {
      trigger.click()
    })

    // Trigger must show committed value, not the uncommitted draft
    expect(trigger.textContent).toBe(committedText)
  })

  it("wires localPicker onto unsynced HoverCard so activating a MenuList item dismisses the card", async ({
    onTestFinished,
  }) => {
    vi.useFakeTimers()
    const restoreResizeObserver = stubResizeObserver()
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
      restoreResizeObserver()
      vi.useRealTimers()
    })

    const config: AdaptiveBuilderConfig = {
      content: createDefaultContent("menu-list"),
      surfaces: {
        base: { id: "hover-card" },
      },
      includeOverlaySync: false,
    }

    await root.render(
      <AdaptiveBuilderStage
        studio={resolveStudio(config)}
        simulatedBreakpoint="base"
      />,
    )

    const trigger = root.container.querySelector<HTMLButtonElement>(
      '[data-slot="hover-card-trigger"]',
    )
    assert.isNotNull(trigger)

    await act(async () => {
      trigger.focus()
      trigger.dispatchEvent(new FocusEvent("focus", { bubbles: true }))
      trigger.dispatchEvent(
        new PointerEvent("pointerenter", {
          bubbles: true,
          pointerType: "mouse",
        }),
      )
      await vi.advanceTimersByTimeAsync(700)
    })

    const contentBefore = document.querySelector(
      '[data-slot="hover-card-content"]',
    )
    assert.isNotNull(contentBefore)

    const menuItem =
      contentBefore.querySelector<HTMLElement>('[role="menuitem"]')
    assert.isNotNull(menuItem)

    await act(async () => {
      menuItem.click()
      await vi.advanceTimersByTimeAsync(400)
    })

    // With localPicker wired, activating a menu item closes the HoverCard
    expect(
      document.querySelector('[data-slot="hover-card-content"]'),
    ).toBeNull()
  })
})
