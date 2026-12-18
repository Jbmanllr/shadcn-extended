// @vitest-environment jsdom
import { act } from "react"
import { assert, describe, expect, it, vi } from "vitest"

import { createTestRoot } from "../../../../../../tests/setup/react-client"
import {
  createDefaultContent,
  resolveStudio,
  type AdaptiveBuilderConfig,
} from "../../../../src/playgrounds/adaptive-builder/adaptive-builder-model"
import { AdaptiveBuilderStage } from "../../../../src/playgrounds/adaptive-builder/adaptive-builder-stage"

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

  it("resets an unsynced Drilldown dialog stack back to root after closing and reopening", async ({
    onTestFinished,
  }) => {
    const restoreResizeObserver = stubResizeObserver()
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
      restoreResizeObserver()
    })

    const config: AdaptiveBuilderConfig = {
      content: createDefaultContent("drilldown"),
      surfaces: { base: { id: "dialog" } },
      includeOverlaySync: false,
    }

    await root.render(
      <AdaptiveBuilderStage
        studio={resolveStudio(config)}
        simulatedBreakpoint="base"
      />,
    )

    const trigger = root.container.querySelector<HTMLButtonElement>(
      '[data-slot="dialog-trigger"]',
    )
    assert.isNotNull(trigger)

    await act(async () => {
      trigger.click()
    })

    const notificationsTrigger = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button"),
    ).find((button) => button.textContent?.includes("Notifications"))
    assert.isDefined(notificationsTrigger)

    await act(async () => {
      notificationsTrigger.click()
    })
    expect(document.body.textContent).toContain("Push alerts")

    const closeButton = Array.from(
      document.querySelectorAll<HTMLButtonElement>("button"),
    ).find((button) => button.textContent?.trim() === "Close")
    assert.isDefined(closeButton)

    await act(async () => {
      closeButton.click()
    })

    await act(async () => {
      trigger.click()
    })

    expect(document.body.textContent).toContain("Notifications")
    expect(document.body.textContent).not.toContain("Push alerts")
  })

  it("reads committed value instead of uncommitted draft in payload bodies while an unsynced staged overlay is closed", async ({
    onTestFinished,
  }) => {
    const restoreResizeObserver = stubResizeObserver()
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
      restoreResizeObserver()
    })

    const config: AdaptiveBuilderConfig = {
      content: createDefaultContent("select"),
      surfaces: { base: { id: "dialog", staged: true } },
      includeOverlaySync: false,
    }

    await root.render(
      <AdaptiveBuilderStage
        studio={resolveStudio(config)}
        simulatedBreakpoint="base"
      />,
    )

    const trigger = root.container.querySelector<HTMLButtonElement>(
      '[data-slot="dialog-trigger"]',
    )
    assert.isNotNull(trigger)

    // Open, pick a different draft, then dismiss without Apply (closing via Close/Escape)
    await act(async () => {
      trigger.click()
    })
    const astroRadio = document.querySelector<HTMLElement>(
      '[role="radio"][aria-label="Astro"]',
    )
    assert.isNotNull(astroRadio)
    await act(async () => {
      astroRadio.click()
    })
    expect(astroRadio.getAttribute("aria-checked")).toBe("true")
    expect(document.body.textContent).toContain("Draft (unsaved)")

    // Stub a running animation on the dialog popup so Base UI keeps the payload body mounted
    // during exit while localPicker.open transitions to false.
    const popup = document.querySelector<HTMLElement>(
      '[data-slot="dialog-content"]',
    )
    assert.isNotNull(popup)
    const pendingAnimation = {
      finished: new Promise<void>(() => {}),
    } as unknown as Animation
    popup.getAnimations = () => [pendingAnimation]

    const closeButton = document.querySelector<HTMLButtonElement>(
      '[data-slot="dialog-close"]',
    )
    assert.isNotNull(closeButton)
    await act(async () => {
      closeButton.click()
    })

    // While closing (localPicker.open === false), the mounted RadioGroup must show committed
    // ("React Router") rather than the uncommitted draft ("Astro") — matching Stage popups & Codegen.
    const reactRouterRadio = document.querySelector<HTMLElement>(
      '[role="radio"][aria-label="React Router"]',
    )
    assert.isNotNull(reactRouterRadio)
    expect(reactRouterRadio.getAttribute("aria-checked")).toBe("true")
    expect(
      document
        .querySelector<HTMLElement>('[role="radio"][aria-label="Astro"]')
        ?.getAttribute("aria-checked"),
    ).toBe("false")
  })

  it("closes an unsynced breadcrumb Drawer when a collapsed crumb item is clicked", async ({
    onTestFinished,
  }) => {
    const restoreResizeObserver = stubResizeObserver()
    const root = createTestRoot()
    onTestFinished(() => {
      root.unmount()
      restoreResizeObserver()
    })

    const config: AdaptiveBuilderConfig = {
      content: createDefaultContent("breadcrumb"),
      surfaces: {
        base: { id: "drawer" },
        md: { id: "dropdown-menu" },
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
      '[data-slot="drawer-trigger"]',
    )
    assert.isNotNull(trigger)

    await act(async () => {
      trigger.click()
    })

    const drawerContent = document.querySelector('[data-slot="drawer-content"]')
    assert.isNotNull(drawerContent)

    const collapsedItem = Array.from(
      drawerContent.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ).find((item) => item.textContent?.includes("Workspace"))
    assert.isDefined(collapsedItem)

    await act(async () => {
      collapsedItem.click()
    })

    expect(document.querySelector('[data-slot="drawer-content"]')).toBeNull()
    expect(root.container.textContent).toContain(
      "Active: Workspace (/workspace)",
    )
  })
})
