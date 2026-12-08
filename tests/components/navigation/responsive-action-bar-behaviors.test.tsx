import { createRef, useEffect, useRef, useState } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { cdp, page, userEvent } from "vitest/browser"

import { ResponsiveActionBarDemo } from "../../../registry/base/examples/navigation/responsive-action-bar-demo"
import {
  ResponsiveActionBar,
  ResponsiveActionBarAction,
  ResponsiveActionBarClear,
  ResponsiveActionBarContent,
  ResponsiveActionBarCount,
  ResponsiveActionBarDescription,
  ResponsiveActionBarInput,
  ResponsiveActionBarOverflow,
  ResponsiveActionBarOverflowContent,
  ResponsiveActionBarOverflowItem,
  ResponsiveActionBarOverflowShortcut,
  ResponsiveActionBarOverflowSub,
  ResponsiveActionBarOverflowSubContent,
  ResponsiveActionBarOverflowSubTrigger,
  ResponsiveActionBarOverflowTrigger,
  ResponsiveActionBarSelection,
  ResponsiveActionBarTitle,
  type ResponsiveActionBarAnnouncementsProp,
  type ResponsiveActionBarOverflowActions,
} from "@/components/ui/responsive-action-bar"
import { subscribeCommandShortcut } from "@/lib/keyboard-shortcut-store"
import { runPortalAxe } from "../../setup/axe"
import {
  emulateCoarseTouch,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1024, 768)
})

describe("ResponsiveActionBar behaviors", () => {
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
    await expect
      .element(page.getByRole("toolbar").getByText("3 selected"))
      .toBeVisible()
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

    const demoAxe = await runPortalAxe()
    expect(demoAxe.violations).toEqual([])

    await demoView.unmount()
  })

  it("keeps ResponsiveActionBarDemo icons aria-hidden, avoids toggle layout shift, and covers Link, Input, position, anchor, announcements, and radio items", async () => {
    await page.viewport(1280, 800)
    const demoView = await render(
      <main className="p-4">
        <ResponsiveActionBarDemo />
        <div data-testid="below-demo-sentinel" className="mt-4 border p-2">
          Following card
        </div>
      </main>,
    )

    try {
      const sentinel = page
        .getByTestId("below-demo-sentinel")
        .element() as HTMLElement
      const list = page
        .getByRole("list", { name: "Selectable documents" })
        .element() as HTMLElement

      // Every decorative SVG rendered in the demo toolbar carries aria-hidden="true"
      for (const svg of document.querySelectorAll("main svg")) {
        expect(svg.getAttribute("aria-hidden")).toBe("true")
      }

      // Bottom-anchored sticky toggle produces zero layout shift on list and following content
      const bottomListTopBefore = list.getBoundingClientRect().top
      const bottomSentinelTopBefore = sentinel.getBoundingClientRect().top

      await page.getByRole("button", { name: "Clear selection" }).click()
      await expect
        .poll(() => document.querySelector('[role="toolbar"]'))
        .toBeNull()
      await nextFrames(2)
      expect(list.getBoundingClientRect().top).toBe(bottomListTopBefore)
      expect(sentinel.getBoundingClientRect().top).toBe(bottomSentinelTopBefore)

      await page.getByRole("button", { name: "Select Q4 Launch Plan" }).click()
      await expect.element(page.getByRole("toolbar")).toBeVisible()
      await nextFrames(2)
      expect(list.getBoundingClientRect().top).toBe(bottomListTopBefore)
      expect(sentinel.getBoundingClientRect().top).toBe(bottomSentinelTopBefore)

      // Top-anchored sticky toggle also produces zero layout shift
      await page.getByRole("button", { name: "Top" }).click()
      await expect
        .element(page.getByRole("toolbar"))
        .toHaveAttribute("data-anchor", "top")
      await nextFrames(2)
      const topListTopBefore = list.getBoundingClientRect().top
      const topSentinelTopBefore = sentinel.getBoundingClientRect().top

      await page.getByRole("button", { name: "Clear selection" }).click()
      await expect
        .poll(() => document.querySelector('[role="toolbar"]'))
        .toBeNull()
      await nextFrames(2)
      expect(list.getBoundingClientRect().top).toBe(topListTopBefore)
      expect(sentinel.getBoundingClientRect().top).toBe(topSentinelTopBefore)

      await page.getByRole("button", { name: "Select Q4 Launch Plan" }).click()
      await expect.element(page.getByRole("toolbar")).toBeVisible()
      await nextFrames(2)
      expect(list.getBoundingClientRect().top).toBe(topListTopBefore)
      expect(sentinel.getBoundingClientRect().top).toBe(topSentinelTopBefore)

      // Fixed vs Sticky positioning toggle
      await page.getByRole("button", { name: "Fixed" }).click()
      await expect
        .element(page.getByRole("toolbar"))
        .toHaveAttribute("data-position", "fixed")
      await page.getByRole("button", { name: "Sticky" }).click()
      await expect
        .element(page.getByRole("toolbar"))
        .toHaveAttribute("data-position", "sticky")
      await page.getByRole("button", { name: "Bottom" }).click()
      await expect
        .element(page.getByRole("toolbar"))
        .toHaveAttribute("data-anchor", "bottom")

      // ResponsiveActionBarInput & ResponsiveActionBarLink interactive coverage
      const tagInput = page.getByRole("textbox", { name: "Bulk tag" })
      await expect.element(tagInput).toBeVisible()
      await userEvent.click(tagInput)
      await userEvent.type(tagInput, "release")
      await expect.element(tagInput).toHaveValue("release")

      const inspectLink = page.getByRole("link", { name: "Inspect" })
      await expect.element(inspectLink).toBeVisible()
      await inspectLink.click()
      await expect
        .element(page.getByText(/Inspected 1 document\(s\)/))
        .toBeVisible()

      // Announcements toggle silences every live region when set to announcements={false}
      expect(
        document.querySelectorAll('[role="status"], [aria-live]').length,
      ).toBe(1)
      await page.getByRole("button", { name: "Muted" }).click()
      await expect
        .poll(
          () =>
            document.querySelectorAll('[role="status"], [aria-live]').length,
        )
        .toBe(0)
      await page.getByRole("button", { name: "Announcements On" }).click()
      await expect
        .poll(
          () =>
            document.querySelectorAll('[role="status"], [aria-live]').length,
        )
        .toBe(1)

      // Overflow menu icons carry aria-hidden="true" and RadioGroup/RadioItem updates priority
      await page.getByRole("button", { name: "More actions" }).click()
      const highPriorityRadio = page.getByRole("menuitemradio", {
        name: "High priority",
      })
      await expect.element(highPriorityRadio).toBeVisible()
      for (const svg of document.querySelectorAll(
        '[data-slot="dropdown-menu-content"] svg',
      )) {
        expect(svg.getAttribute("aria-hidden")).toBe("true")
      }
      await highPriorityRadio.click()
      await expect.element(page.getByText(/Priority: High/)).toBeVisible()

      expect((await runPortalAxe()).violations).toEqual([])
    } finally {
      await demoView.unmount()
    }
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

      // Hybrid hardware (touch + hover capability -> any-hover: hover): stays visible
      await session.send("Emulation.setEmitTouchEventsForMouse", {
        enabled: true,
        configuration: "desktop",
      })
      await nextFrames(2)
      expect(window.matchMedia("(any-hover: hover)").matches).toBe(true)
      expect(getComputedStyle(shortcut.element()).display).not.toBe("none")

      // Pure touch hardware (pointer: coarse + any-hover: none): hidden via CSS
      await emulateCoarseTouch(1200, 800, { setViewport: false })
      expect(window.matchMedia("(pointer: coarse)").matches).toBe(true)
      expect(window.matchMedia("(any-hover: none)").matches).toBe(true)
      expect(getComputedStyle(shortcut.element()).display).toBe("none")
    } finally {
      await resetEmulation()
      await view.unmount()
    }
  })

  it("allocates zero window.matchMedia listeners when mounted with default bar responsive policy", async () => {
    const matchMediaSpy = vi.spyOn(window, "matchMedia")
    const view = await render(
      <ResponsiveActionBar open={true}>
        <ResponsiveActionBarContent>
          <ResponsiveActionBarSelection>
            <ResponsiveActionBarCount>2 selected</ResponsiveActionBarCount>
            <ResponsiveActionBarClear />
          </ResponsiveActionBarSelection>
          <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
        </ResponsiveActionBarContent>
      </ResponsiveActionBar>,
    )
    try {
      await nextFrames(2)
      expect(matchMediaSpy).not.toHaveBeenCalled()
    } finally {
      await view.unmount()
    }
  })

  it("supports default, localized, partial, and suppressed live-region announcements on open/close transitions", async () => {
    await page.viewport(1200, 800)

    function AnnouncementFixture({
      announcements,
    }: {
      readonly announcements?: ResponsiveActionBarAnnouncementsProp | undefined
    }) {
      const [open, setOpen] = useState(false)
      return (
        <main>
          <button type="button" onClick={() => setOpen((current) => !current)}>
            Toggle bar
          </button>
          <ResponsiveActionBar
            open={open}
            onOpenChange={(nextOpen) => setOpen(nextOpen)}
            announcements={announcements}
          >
            <ResponsiveActionBarContent>
              <ResponsiveActionBarClear />
              <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
            </ResponsiveActionBarContent>
          </ResponsiveActionBar>
        </main>
      )
    }

    // 1. Default English strings
    const defaultView = await render(<AnnouncementFixture />)
    const defaultRegion = () =>
      document.querySelector<HTMLElement>(
        '[data-slot="responsive-action-bar-live-region"]',
      )
    expect(defaultRegion()).not.toBeNull()
    expect(defaultRegion()?.textContent).toBe("")
    await page.getByRole("button", { name: "Toggle bar" }).click()
    await expect
      .poll(() => defaultRegion()?.textContent)
      .toBe("Selection actions available")
    await page.getByRole("button", { name: "Toggle bar" }).click()
    await expect
      .poll(() => defaultRegion()?.textContent)
      .toBe("Selection cleared")
    await defaultView.unmount()

    // 2. Fully localized announcements
    const localizedView = await render(
      <AnnouncementFixture
        announcements={{
          opened: "Actions disponibles",
          closed: "Sélection effacée",
        }}
      />,
    )
    await page.getByRole("button", { name: "Toggle bar" }).click()
    await expect
      .poll(() => defaultRegion()?.textContent)
      .toBe("Actions disponibles")
    await page.getByRole("button", { name: "Toggle bar" }).click()
    await expect
      .poll(() => defaultRegion()?.textContent)
      .toBe("Sélection effacée")
    await localizedView.unmount()

    // 3. Partial override (falls back to English default for omitted key)
    const partialView = await render(
      <AnnouncementFixture announcements={{ opened: "Aktionen bereit" }} />,
    )
    await page.getByRole("button", { name: "Toggle bar" }).click()
    await expect
      .poll(() => defaultRegion()?.textContent)
      .toBe("Aktionen bereit")
    await page.getByRole("button", { name: "Toggle bar" }).click()
    await expect
      .poll(() => defaultRegion()?.textContent)
      .toBe("Selection cleared")
    await partialView.unmount()

    // 4. Suppressed announcements={false} removes every role="status" and aria-live region even with ResponsiveActionBarCount rendered
    function SuppressedWithCountFixture() {
      const [count, setCount] = useState(0)
      return (
        <main>
          <button
            type="button"
            onClick={() => setCount((current) => current + 1)}
          >
            Add selection
          </button>
          <button type="button" onClick={() => setCount(0)}>
            Reset selection
          </button>
          <ResponsiveActionBar
            open={count > 0}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) {
                setCount(0)
              }
            }}
            announcements={false}
          >
            <ResponsiveActionBarContent>
              <ResponsiveActionBarSelection>
                <ResponsiveActionBarCount>
                  {count} selected
                </ResponsiveActionBarCount>
                <ResponsiveActionBarClear />
              </ResponsiveActionBarSelection>
              <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
            </ResponsiveActionBarContent>
          </ResponsiveActionBar>
        </main>
      )
    }

    const suppressedView = await render(<SuppressedWithCountFixture />)
    expect(defaultRegion()).toBeNull()
    expect(
      document.querySelectorAll('[role="status"], [aria-live]').length,
    ).toBe(0)
    await page.getByRole("button", { name: "Add selection" }).click()
    await expect.element(page.getByText("1 selected")).toBeVisible()
    expect(defaultRegion()).toBeNull()
    expect(
      document.querySelectorAll('[role="status"], [aria-live]').length,
    ).toBe(0)
    await page.getByRole("button", { name: "Add selection" }).click()
    await expect.element(page.getByText("2 selected")).toBeVisible()
    expect(
      document.querySelectorAll('[role="status"], [aria-live]').length,
    ).toBe(0)
    await page.getByRole("button", { name: "Reset selection" }).click()
    await expect
      .poll(() => document.querySelector('[role="toolbar"]'))
      .toBeNull()
    expect(defaultRegion()).toBeNull()
    expect(
      document.querySelectorAll('[role="status"], [aria-live]').length,
    ).toBe(0)
    await suppressedView.unmount()

    // 5. Single live-region mutation verification across simultaneous open + count mount,
    //    selection-count updates while open, simultaneous close + count reset, and Drawer surface
    function SingleChannelFixture() {
      const [count, setCount] = useState(0)
      return (
        <main>
          <button
            type="button"
            onClick={() => setCount((current) => current + 1)}
          >
            Select next
          </button>
          <button
            type="button"
            onClick={() => setCount((current) => Math.max(0, current - 1))}
          >
            Deselect one
          </button>
          <button type="button" onClick={() => setCount(0)}>
            Clear all
          </button>
          <ResponsiveActionBar
            open={count > 0}
            onOpenChange={(nextOpen) => {
              if (!nextOpen) {
                setCount(0)
              }
            }}
          >
            <ResponsiveActionBarContent>
              <ResponsiveActionBarSelection>
                <ResponsiveActionBarCount>
                  {count} selected
                </ResponsiveActionBarCount>
                <ResponsiveActionBarClear />
              </ResponsiveActionBarSelection>
              <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
            </ResponsiveActionBarContent>
          </ResponsiveActionBar>
        </main>
      )
    }

    const singleChannelView = await render(<SingleChannelFixture />)
    const liveEl = defaultRegion()!
    expect(liveEl).not.toBeNull()

    const announcementsLog: string[] = []
    const observer = new MutationObserver(() => {
      announcementsLog.push(liveEl.textContent ?? "")
    })
    observer.observe(liveEl, {
      childList: true,
      characterData: true,
      subtree: true,
    })

    try {
      // 0 -> 1: simultaneous open + Count mount emits exactly 1 announcement
      await page.getByRole("button", { name: "Select next" }).click()
      await expect
        .element(page.getByRole("toolbar").getByText("1 selected"))
        .toBeVisible()
      await nextFrames(2)
      expect(
        document.querySelectorAll('[role="status"], [aria-live]').length,
      ).toBe(1)
      expect(announcementsLog).toEqual(["Selection actions available"])

      // 1 -> 2 while open: announces updated selection count once
      announcementsLog.length = 0
      await page.getByRole("button", { name: "Select next" }).click()
      await expect
        .element(page.getByRole("toolbar").getByText("2 selected"))
        .toBeVisible()
      await nextFrames(2)
      expect(announcementsLog).toEqual(["2 selected"])

      // 2 -> 1 while open: announces decremented selection count once
      announcementsLog.length = 0
      await page.getByRole("button", { name: "Deselect one" }).click()
      await expect
        .element(page.getByRole("toolbar").getByText("1 selected"))
        .toBeVisible()
      await nextFrames(2)
      expect(announcementsLog).toEqual(["1 selected"])

      // 1 -> 0: close emits exactly 1 announcement ("Selection cleared")
      announcementsLog.length = 0
      await page.getByRole("button", { name: "Clear all" }).click()
      await expect
        .poll(() => document.querySelector('[role="toolbar"]'))
        .toBeNull()
      await nextFrames(2)
      expect(announcementsLog).toEqual(["Selection cleared"])

      // Re-open 0 -> 1: coalesces again to single open announcement
      announcementsLog.length = 0
      await page.getByRole("button", { name: "Select next" }).click()
      await expect
        .element(page.getByRole("toolbar").getByText("1 selected"))
        .toBeVisible()
      await nextFrames(2)
      expect(announcementsLog).toEqual(["Selection actions available"])
    } finally {
      observer.disconnect()
      await singleChannelView.unmount()
    }
  })

  it("forwards Overflow Menu.Root props (actionsRef across all Surfaces, onItemHighlighted, orientation, highlightItemOnHover, closeParentOnEsc)", async () => {
    const highlightedLabels: Array<string | undefined> = []
    const dropdownActionsRef =
      createRef<ResponsiveActionBarOverflowActions | null>()

    // 1. Dropdown: actionsRef, onItemHighlighted, orientation="horizontal", highlightItemOnHover={false}, closeParentOnEsc
    await page.viewport(1200, 800)
    const dropdownView = await render(
      <main className="p-8">
        <ResponsiveActionBar open>
          <ResponsiveActionBarContent>
            <ResponsiveActionBarOverflow
              actionsRef={dropdownActionsRef}
              orientation="horizontal"
              highlightItemOnHover={false}
              closeParentOnEsc
              onItemHighlighted={(_item, details) => {
                if (details.label !== undefined) {
                  highlightedLabels.push(details.label)
                }
              }}
            >
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent>
                <ResponsiveActionBarOverflowItem>
                  First
                </ResponsiveActionBarOverflowItem>
                <ResponsiveActionBarOverflowItem>
                  Second
                </ResponsiveActionBarOverflowItem>
                <ResponsiveActionBarOverflowSub closeParentOnEsc>
                  <ResponsiveActionBarOverflowSubTrigger>
                    Nested
                  </ResponsiveActionBarOverflowSubTrigger>
                  <ResponsiveActionBarOverflowSubContent>
                    <ResponsiveActionBarOverflowItem>
                      Inner item
                    </ResponsiveActionBarOverflowItem>
                  </ResponsiveActionBarOverflowSubContent>
                </ResponsiveActionBarOverflowSub>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </main>,
    )

    await page.getByRole("button", { name: "More actions" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "First" }))
      .toBeVisible()

    // Hovering Second with highlightItemOnHover={false} does NOT highlight it
    const secondItem = page
      .getByRole("menuitem", { name: "Second" })
      .element() as HTMLElement
    await userEvent.hover(secondItem)
    await nextFrames(2)
    expect(secondItem.hasAttribute("data-highlighted")).toBe(false)

    // Horizontal orientation responds to ArrowRight and fires onItemHighlighted
    await userEvent.keyboard("{ArrowRight}")
    await expect.poll(() => highlightedLabels.length > 0).toBe(true)

    // Imperative actionsRef.current.close() closes DropdownMenu
    expect(dropdownActionsRef.current).not.toBeNull()
    dropdownActionsRef.current?.close()
    await expect
      .poll(() => document.querySelector('[data-slot="dropdown-menu-content"]'))
      .toBeNull()

    // closeParentOnEsc: opening Submenu and pressing Escape once closes BOTH submenu and parent Overflow
    await page.getByRole("button", { name: "More actions" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Nested" }))
      .toBeVisible()
    await page.getByRole("menuitem", { name: "Nested" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Inner item" }))
      .toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => document.querySelector('[data-slot="dropdown-menu-content"]'))
      .toBeNull()

    await dropdownView.unmount()

    // 2. Drawer Overflow actionsRef.current.close()
    await page.viewport(390, 844)
    const drawerActionsRef =
      createRef<ResponsiveActionBarOverflowActions | null>()
    const drawerView = await render(
      <main>
        <ResponsiveActionBar open>
          <ResponsiveActionBarContent>
            <ResponsiveActionBarOverflow actionsRef={drawerActionsRef}>
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent>
                <ResponsiveActionBarOverflowItem>
                  Export
                </ResponsiveActionBarOverflowItem>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </main>,
    )

    await page.getByRole("button", { name: "More actions" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Export" }))
      .toBeVisible()
    drawerActionsRef.current?.close()
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
    await drawerView.unmount()

    // 3. Sheet Overflow actionsRef.current.close()
    const sheetActionsRef =
      createRef<ResponsiveActionBarOverflowActions | null>()
    const sheetView = await render(
      <main>
        <ResponsiveActionBar open>
          <ResponsiveActionBarContent>
            <ResponsiveActionBarOverflow
              actionsRef={sheetActionsRef}
              responsive={{ base: { surface: "sheet", edge: "right" } }}
            >
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent>
                <ResponsiveActionBarOverflowItem>
                  Export
                </ResponsiveActionBarOverflowItem>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </main>,
    )

    await page.getByRole("button", { name: "More actions" }).click()
    await expect
      .element(page.getByRole("menuitem", { name: "Export" }))
      .toBeVisible()
    sheetActionsRef.current?.close()
    await expect
      .poll(() => document.querySelector('[data-slot="sheet-content"]'))
      .toBeNull()
    await sheetView.unmount()
  })

  it("forwards render prop on Content, Title, Description, and OverflowContent across bar, Drawer, and Sheet with zero axe violations", async () => {
    // 1. "bar" Content + "dropdown" OverflowContent with element & function render
    await page.viewport(1200, 800)
    const barView = await render(
      <main>
        <ResponsiveActionBar open>
          <ResponsiveActionBarContent
            render={
              <div
                data-custom-render="bar-element"
                data-testid="custom-bar-content"
              />
            }
          >
            <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
            <ResponsiveActionBarOverflow defaultOpen>
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent
                render={(props) => (
                  <div
                    {...props}
                    data-custom-render="dropdown-fn"
                    data-testid="custom-dropdown-overflow"
                  />
                )}
              >
                <ResponsiveActionBarOverflowItem>
                  Duplicate
                </ResponsiveActionBarOverflowItem>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </main>,
    )

    const customBar = page.getByTestId("custom-bar-content").element()
    expect(customBar.getAttribute("data-custom-render")).toBe("bar-element")
    expect(customBar.getAttribute("role")).toBe("toolbar")
    const customDropdown = page
      .getByTestId("custom-dropdown-overflow")
      .element()
    expect(customDropdown.getAttribute("data-custom-render")).toBe(
      "dropdown-fn",
    )
    expect(customDropdown.getAttribute("data-surface")).toBe("dropdown")
    expect((await runPortalAxe()).violations).toEqual([])
    await barView.unmount()

    // 2. "drawer" Content, Title, Description, and OverflowContent render
    await page.viewport(390, 844)
    const drawerView = await render(
      <main>
        <ResponsiveActionBar
          open
          responsive={{ base: { surface: "drawer", edge: "bottom" } }}
        >
          <ResponsiveActionBarContent
            render={(props) => (
              <div
                {...props}
                data-custom-render="drawer-fn"
                data-testid="custom-drawer-bar"
              />
            )}
          >
            <ResponsiveActionBarTitle
              render={<h3 data-testid="custom-drawer-title" />}
            >
              Drawer Bulk Actions
            </ResponsiveActionBarTitle>
            <ResponsiveActionBarDescription
              render={(props) => (
                <div {...props} data-testid="custom-drawer-desc" />
              )}
            >
              Drawer description
            </ResponsiveActionBarDescription>
            <ResponsiveActionBarOverflow>
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent
                render={
                  <div
                    data-custom-render="drawer-overflow-element"
                    data-testid="custom-drawer-overflow"
                  />
                }
              >
                <ResponsiveActionBarOverflowItem>
                  Duplicate
                </ResponsiveActionBarOverflowItem>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </main>,
    )

    expect(
      page
        .getByTestId("custom-drawer-bar")
        .element()
        .getAttribute("data-custom-render"),
    ).toBe("drawer-fn")
    expect(page.getByTestId("custom-drawer-title").element().tagName).toBe("H3")
    expect(page.getByTestId("custom-drawer-desc").element().tagName).toBe("DIV")
    await page.getByRole("button", { name: "More actions" }).click()
    await expect
      .element(page.getByTestId("custom-drawer-overflow"))
      .toBeVisible()
    expect(
      page
        .getByTestId("custom-drawer-overflow")
        .element()
        .getAttribute("data-custom-render"),
    ).toBe("drawer-overflow-element")
    expect((await runPortalAxe()).violations).toEqual([])
    await drawerView.unmount()

    // 3. "sheet" Content, Title, Description, and OverflowContent render
    const sheetView = await render(
      <main>
        <ResponsiveActionBar
          open
          responsive={{ base: { surface: "sheet", edge: "bottom" } }}
        >
          <ResponsiveActionBarContent
            render={
              <div
                data-custom-render="sheet-element"
                data-testid="custom-sheet-bar"
              />
            }
          >
            <ResponsiveActionBarTitle
              render={<h3 data-testid="custom-sheet-title" />}
            >
              Sheet Bulk Actions
            </ResponsiveActionBarTitle>
            <ResponsiveActionBarDescription
              render={<div data-testid="custom-sheet-desc" />}
            >
              Sheet description
            </ResponsiveActionBarDescription>
            <ResponsiveActionBarOverflow
              responsive={{ base: { surface: "sheet", edge: "right" } }}
            >
              <ResponsiveActionBarOverflowTrigger />
              <ResponsiveActionBarOverflowContent
                render={(props) => (
                  <div
                    {...props}
                    data-custom-render="sheet-overflow-fn"
                    data-testid="custom-sheet-overflow"
                  />
                )}
              >
                <ResponsiveActionBarOverflowItem>
                  Duplicate
                </ResponsiveActionBarOverflowItem>
              </ResponsiveActionBarOverflowContent>
            </ResponsiveActionBarOverflow>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </main>,
    )

    expect(
      page
        .getByTestId("custom-sheet-bar")
        .element()
        .getAttribute("data-custom-render"),
    ).toBe("sheet-element")
    expect(page.getByTestId("custom-sheet-title").element().tagName).toBe("H3")
    expect(page.getByTestId("custom-sheet-desc").element().tagName).toBe("DIV")
    await page.getByRole("button", { name: "More actions" }).click()
    await expect
      .element(page.getByTestId("custom-sheet-overflow"))
      .toBeVisible()
    expect(
      page
        .getByTestId("custom-sheet-overflow")
        .element()
        .getAttribute("data-custom-render"),
    ).toBe("sheet-overflow-fn")
    expect((await runPortalAxe()).violations).toEqual([])
    await sheetView.unmount()
  })

  it("restores focus via shared resolveAndFocusTarget on bar dismissal (default fallback, explicit ref, false, and () => undefined)", async () => {
    await page.viewport(1200, 800)

    function FocusFixture({
      mode,
    }: {
      readonly mode: "default" | "ref" | "false" | "undefined-fn"
    }) {
      const [open, setOpen] = useState(true)
      const explicitTargetRef = useRef<HTMLButtonElement | null>(null)
      const finalFocus =
        mode === "ref"
          ? explicitTargetRef
          : mode === "false"
            ? false
            : mode === "undefined-fn"
              ? () => undefined
              : undefined

      return (
        <main>
          <button type="button" data-testid="external-origin">
            Origin
          </button>
          <button
            ref={explicitTargetRef}
            type="button"
            data-testid="explicit-target"
          >
            Explicit target
          </button>
          <ResponsiveActionBar
            open={open}
            onOpenChange={(nextOpen) => setOpen(nextOpen)}
          >
            <ResponsiveActionBarContent finalFocus={finalFocus}>
              <ResponsiveActionBarClear />
              <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
            </ResponsiveActionBarContent>
          </ResponsiveActionBar>
        </main>
      )
    }

    // 1. Default restores to last external focused button
    const defaultView = await render(<FocusFixture mode="default" />)
    const originBtn = page
      .getByTestId("external-origin")
      .element() as HTMLElement
    originBtn.focus()
    expect(document.activeElement).toBe(originBtn)
    await page.getByRole("button", { name: "Clear selection" }).click()
    await expect.poll(() => document.activeElement).toBe(originBtn)
    await defaultView.unmount()

    // 2. Explicit RefObject focuses explicit target
    const refView = await render(<FocusFixture mode="ref" />)
    const refOrigin = page
      .getByTestId("external-origin")
      .element() as HTMLElement
    const explicitTarget = page
      .getByTestId("explicit-target")
      .element() as HTMLElement
    refOrigin.focus()
    await page.getByRole("button", { name: "Clear selection" }).click()
    await expect.poll(() => document.activeElement).toBe(explicitTarget)
    await refView.unmount()

    // 3. finalFocus={false} suppresses restoration
    const falseView = await render(<FocusFixture mode="false" />)
    const falseOrigin = page
      .getByTestId("external-origin")
      .element() as HTMLElement
    falseOrigin.focus()
    await page.getByRole("button", { name: "Clear selection" }).click()
    await nextFrames(2)
    expect(document.activeElement).not.toBe(falseOrigin)
    await falseView.unmount()

    // 4. finalFocus={() => undefined} suppresses restoration (Base UI / resolveAndFocusTarget contract)
    const undefFnView = await render(<FocusFixture mode="undefined-fn" />)
    const undefOrigin = page
      .getByTestId("external-origin")
      .element() as HTMLElement
    undefOrigin.focus()
    await page.getByRole("button", { name: "Clear selection" }).click()
    await nextFrames(2)
    expect(document.activeElement).not.toBe(undefOrigin)
    await undefFnView.unmount()
  })

  it("routes bar Escape dismissal through keyboard-shortcut-store in true LIFO order with fallthrough on cancel", async () => {
    await page.viewport(1024, 768)
    const events: string[] = []
    let cancelBarDismiss = true

    const unsubLower = subscribeCommandShortcut(
      "escape",
      (event) => {
        events.push("lower")
        event.preventDefault()
      },
      { preventDefault: false },
    )

    let unsubUpper: (() => void) | null = null
    const view = await render(
      <main>
        <ResponsiveActionBar
          defaultOpen
          onOpenChange={(nextOpen, details) => {
            if (!nextOpen) {
              events.push(`bar:${details.reason}`)
              if (cancelBarDismiss) {
                details.cancel()
              }
            }
          }}
        >
          <ResponsiveActionBarContent>
            <ResponsiveActionBarCount>2 selected</ResponsiveActionBarCount>
            <ResponsiveActionBarInput aria-label="Inline tag" />
            <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </main>,
    )

    try {
      await expect.element(page.getByRole("toolbar")).toBeVisible()

      // 1. Register an upper Escape subscriber AFTER ResponsiveActionBar mounts.
      // Pressing Escape must unwind LIFO: upper consumes first, bar stays open.
      unsubUpper = subscribeCommandShortcut(
        "escape",
        (event) => {
          events.push("upper")
          event.preventDefault()
        },
        { preventDefault: false },
      )

      await userEvent.keyboard("{Escape}")
      expect(events).toEqual(["upper"])
      await expect.element(page.getByRole("toolbar")).toBeVisible()

      // Remove upper subscriber so ResponsiveActionBar is now topmost.
      unsubUpper()
      unsubUpper = null

      // 2. When ResponsiveActionBar cancels Escape, it leaves defaultPrevented false -> falls through to lower!
      events.length = 0
      await userEvent.keyboard("{Escape}")
      expect(events).toEqual(["bar:escape-key", "lower"])
      await expect.element(page.getByRole("toolbar")).toBeVisible()

      // 3. When ResponsiveActionBar allows dismissal (even with focus in internal input),
      // it dismisses and calls preventDefault() so lower does NOT run on that keypress.
      events.length = 0
      cancelBarDismiss = false
      const inlineInput = page
        .getByRole("textbox", { name: "Inline tag" })
        .element() as HTMLInputElement
      inlineInput.focus()
      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => document.querySelector('[role="toolbar"]'))
        .toBeNull()
      expect(events).toEqual(["bar:escape-key"])

      // 4. Subsequent Escape reaches lower subscriber cleanly.
      await userEvent.keyboard("{Escape}")
      expect(events).toEqual(["bar:escape-key", "lower"])
    } finally {
      unsubUpper?.()
      unsubLower()
      await view.unmount()
    }
  })

  it("portals wrapped Title/Description into DrawerHeader and SheetHeader and ignores Escape from external ARIA editable targets", async () => {
    const titleCounts = { mounts: 0, unmounts: 0 }
    const q = (s: string) => document.querySelector<HTMLElement>(s)!
    function TitleProbe() {
      useEffect(() => {
        titleCounts.mounts += 1
        return () => void (titleCounts.unmounts += 1)
      }, [])
      return null
    }
    const WrappedActionBarHeader = ({
      title,
      description,
    }: {
      readonly title: string
      readonly description: string
    }) => (
      <>
        <ResponsiveActionBarTitle>
          {title}
          <TitleProbe />
        </ResponsiveActionBarTitle>
        <ResponsiveActionBarDescription>
          {description}
        </ResponsiveActionBarDescription>
      </>
    )

    await page.viewport(390, 844)
    for (const surface of ["drawer", "sheet"] as const) {
      titleCounts.mounts = 0
      titleCounts.unmounts = 0
      const title = `Wrapped ${surface} Actions`
      const edge = surface === "drawer" ? "bottom" : "right"
      const renderSurface = (tick: number) => (
        <main data-tick={tick}>
          <ResponsiveActionBar open responsive={{ base: { surface, edge } }}>
            <ResponsiveActionBarContent showCloseButton={surface === "sheet"}>
              <WrappedActionBarHeader
                title={title}
                description={`Wrapped ${surface} desc`}
              />
              <ResponsiveActionBarSelection>
                <ResponsiveActionBarCount>3 selected</ResponsiveActionBarCount>
                <ResponsiveActionBarClear />
              </ResponsiveActionBarSelection>
              <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
            </ResponsiveActionBarContent>
          </ResponsiveActionBar>
        </main>
      )
      const view = await render(renderSurface(0))

      try {
        await expect
          .element(page.getByRole("dialog", { name: title }))
          .toHaveAttribute("data-surface", surface)
        await view.rerender(renderSurface(1))
        await nextFrames(2)
        expect([titleCounts.mounts, titleCounts.unmounts]).toEqual([1, 0])

        const header = q(`[data-slot="${surface}-header"]`)
        const toolbar = q('[data-slot="responsive-action-bar-toolbar"]')
        const titleEl = q(`[data-slot="${surface}-title"]`)
        const descEl = q(`[data-slot="${surface}-description"]`)
        expect(header.hidden).toBe(false)
        expect(header.contains(titleEl)).toBe(true)
        expect(header.contains(descEl)).toBe(true)
        expect(toolbar.contains(titleEl)).toBe(false)
        expect(toolbar.contains(descEl)).toBe(false)
        expect(toolbar.getAttribute("aria-labelledby")).toBe(titleEl.id)
        if (surface === "sheet") {
          expect(toolbar.className).toContain("pt-0")
        }
        expect((await runPortalAxe()).violations).toEqual([])
      } finally {
        await view.unmount()
      }
    }

    await page.viewport(1200, 800)
    const dismissReasons: string[] = []
    const escapeView = await render(
      <main>
        <div
          role="combobox"
          aria-controls="external-combobox-listbox"
          aria-expanded="false"
          aria-label="External combobox"
          tabIndex={0}
          data-testid="external-combobox"
        >
          <span tabIndex={0} data-testid="external-combobox-child">
            Option search
          </span>
        </div>
        <div
          role="textbox"
          aria-label="External ARIA textbox"
          tabIndex={0}
          data-testid="external-aria-textbox"
        />
        <button type="button" data-testid="external-non-editable">
          Regular button
        </button>
        <ResponsiveActionBar
          defaultOpen
          onOpenChange={(nextOpen, details) =>
            void (!nextOpen && dismissReasons.push(details.reason))
          }
        >
          <ResponsiveActionBarContent>
            <ResponsiveActionBarCount>2 selected</ResponsiveActionBarCount>
            <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
          </ResponsiveActionBarContent>
        </ResponsiveActionBar>
      </main>,
    )

    try {
      await expect.element(page.getByRole("toolbar")).toBeVisible()
      for (const id of [
        "external-combobox",
        "external-combobox-child",
        "external-aria-textbox",
      ]) {
        ;(page.getByTestId(id).element() as HTMLElement).focus()
        await userEvent.keyboard("{Escape}")
        expect(dismissReasons).toEqual([])
        await expect.element(page.getByRole("toolbar")).toBeVisible()
      }
      ;(
        page.getByTestId("external-non-editable").element() as HTMLElement
      ).focus()
      await userEvent.keyboard("{Escape}")
      await expect.poll(() => dismissReasons).toEqual(["escape-key"])
    } finally {
      await escapeView.unmount()
    }
  })

  it("keeps all 4 ActionBar peek buttons unclipped at 390x844, wraps OverflowTitle in Header with zero warnings, and shows desktop Surface hint", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    await page.viewport(1280, 800)
    const view = await render(
      <main className="p-4">
        <ResponsiveActionBarDemo />
      </main>,
    )

    try {
      await page.getByRole("button", { name: "Non-Modal Drawer" }).click()
      await expect.element(page.getByText(/Surface: bar/i)).toBeVisible()
      await expect.element(page.getByText(/below md/i)).toBeVisible()

      await page.viewport(390, 844)
      const drawer = page.getByRole("dialog", { name: "Bulk Actions" })
      await expect.element(drawer).toHaveAttribute("data-surface", "drawer")

      const actionButtons = [
        drawer.getByRole("button", { name: /Clear/i }),
        drawer.getByRole("button", { name: "Archive" }),
        drawer.getByRole("button", { name: "Delete" }),
        drawer.getByRole("button", { name: "More actions" }),
      ] as const

      for (const button of actionButtons) {
        await expect.element(button).toBeVisible()
      }

      // Wait for 450ms Drawer entrance transition to settle
      await expect
        .poll(() => actionButtons[0].element().getBoundingClientRect().bottom)
        .toBeLessThanOrEqual(window.innerHeight - 12)

      for (const button of actionButtons) {
        const el = button.element() as HTMLElement
        const rect = el.getBoundingClientRect()
        expect(rect.bottom).toBeLessThanOrEqual(window.innerHeight - 12)
        const hit = document.elementFromPoint(
          rect.left + rect.width / 2,
          rect.top + rect.height / 2,
        )
        expect(hit !== null && el.contains(hit)).toBe(true)
      }

      // Open Overflow Drawer -> title must sit inside padded DrawerHeader with zero dev warnings
      await actionButtons[3].click()
      const overflowDrawer = page.getByRole("dialog", { name: "More Actions" })
      await expect.element(overflowDrawer).toBeVisible()
      await nextFrames(6)

      const overflowTitle = overflowDrawer.getByText("More Actions").element()
      const overflowHeader = overflowTitle.closest(
        '[data-slot="drawer-header"]',
      )
      expect(overflowHeader).not.toBeNull()
      const overflowPopupRect = overflowDrawer.element().getBoundingClientRect()
      const titleRect = overflowTitle.getBoundingClientRect()
      expect(titleRect.left).toBeGreaterThanOrEqual(overflowPopupRect.left + 12)
      expect(titleRect.top).toBeGreaterThanOrEqual(overflowPopupRect.top + 12)

      expect((await runPortalAxe()).violations).toEqual([])
      expect(errorSpy).not.toHaveBeenCalled()
      expect(warnSpy).not.toHaveBeenCalled()
    } finally {
      await view.unmount()
    }
  })

  it("preserves controlled Sheet Overflow drill-down when parent keeps open={true} and resets silently on external open: true -> false", async () => {
    await page.viewport(1024, 768)
    const overflowOpenChanges: boolean[] = []

    function ControlledOverflowHarness() {
      const [overflowOpen, setOverflowOpen] = useState(true)
      const [lockOpen, setLockOpen] = useState(true)

      return (
        <main className="p-4">
          <button
            type="button"
            data-testid="force-close-overflow"
            onClick={() => {
              setLockOpen(false)
              setOverflowOpen(false)
            }}
          >
            Force close overflow
          </button>
          <button
            type="button"
            onClick={() => {
              setOverflowOpen(true)
            }}
          >
            Reopen overflow
          </button>
          <ResponsiveActionBar open>
            <ResponsiveActionBarContent>
              <ResponsiveActionBarAction>Archive</ResponsiveActionBarAction>
              <ResponsiveActionBarOverflow
                responsive={{ base: { surface: "sheet", edge: "right" } }}
                open={overflowOpen}
                onOpenChange={(next) => {
                  overflowOpenChanges.push(next)
                  if (!lockOpen) {
                    setOverflowOpen(next)
                  }
                }}
              >
                <ResponsiveActionBarOverflowTrigger />
                <ResponsiveActionBarOverflowContent showCloseButton>
                  <ResponsiveActionBarOverflowItem>
                    Export CSV
                  </ResponsiveActionBarOverflowItem>
                  <ResponsiveActionBarOverflowSub>
                    <ResponsiveActionBarOverflowSubTrigger>
                      Move to
                    </ResponsiveActionBarOverflowSubTrigger>
                    <ResponsiveActionBarOverflowSubContent>
                      <ResponsiveActionBarOverflowItem>
                        Archive folder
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

    const view = await render(<ControlledOverflowHarness />)
    try {
      // Drill into "Move to" submenu inside controlled Sheet Overflow
      await page.getByRole("menuitem", { name: "Move to" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Archive folder" }))
        .toBeVisible()

      // Dismiss request via Sheet Close button while parent keeps open={true}:
      // onOpenChange(false) fires, but Sheet stays open AND drill-down depth is preserved!
      await page.getByRole("button", { name: "Close" }).click()
      await nextFrames(3)
      expect(overflowOpenChanges).toContain(false)
      await expect
        .element(page.getByRole("menuitem", { name: "Archive folder" }))
        .toBeVisible()

      // External controlled open: true -> false silently resets drill-down back to root menu on reopen
      const changesBeforeClose = overflowOpenChanges.length
      ;(
        page.getByTestId("force-close-overflow").element() as HTMLButtonElement
      ).click()
      await expect
        .poll(() => document.querySelector('[data-slot="sheet-content"]'))
        .toBeNull()
      expect(overflowOpenChanges.length).toBe(changesBeforeClose)

      await page.getByRole("button", { name: "Reopen overflow" }).click()
      await expect
        .element(page.getByRole("menuitem", { name: "Export CSV" }))
        .toBeVisible()
    } finally {
      await view.unmount()
    }
  })
})
