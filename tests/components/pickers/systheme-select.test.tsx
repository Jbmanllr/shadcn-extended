import { useState } from "react"
import { Field } from "@base-ui/react/field"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { render } from "vitest-browser-react"
import { page, userEvent } from "vitest/browser"

import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  SysthemeSelect,
  SysthemeSelectApply,
  SysthemeSelectCancel,
  SysthemeSelectClear,
  SysthemeSelectContent,
  SysthemeSelectDescription,
  SysthemeSelectFooter,
  SysthemeSelectGroup,
  SysthemeSelectHeader,
  SysthemeSelectItem,
  SysthemeSelectItemContent,
  SysthemeSelectItemDescription,
  SysthemeSelectItemMedia,
  SysthemeSelectItemTitle,
  SysthemeSelectLabel,
  SysthemeSelectReset,
  SysthemeSelectScrollDownButton,
  SysthemeSelectScrollUpButton,
  SysthemeSelectSeparator,
  SysthemeSelectTitle,
  SysthemeSelectTrigger,
  SysthemeSelectValue,
} from "@/components/ui/systheme-select"
import { SysthemeSelectDemo } from "../../../registry/shadcn/examples/pickers/systheme-select-demo"
import { runAxe } from "../../setup/axe"
import {
  dispatchTouchDrag,
  dispatchTouchTap,
  dispatchVerticalSwipeDismiss,
  nextFrames,
  resetEmulation,
} from "../../setup/browser-helpers"
import { sheetSurface } from "@/components/ui/sheet-surface"

afterEach(async () => {
  vi.restoreAllMocks()
  await resetEmulation()
  await page.viewport(1280, 800)
})

const REGIONS = [
  {
    value: "us-east",
    label: "US East (N. Virginia)",
    subtitle: "Primary North America",
  },
  {
    value: "us-west",
    label: "US West (Oregon)",
    subtitle: "West Coast backup",
    disabled: true,
  },
  { value: "eu-west", label: "EU West (Dublin)", subtitle: "GDPR primary" },
  {
    value: "eu-central",
    label: "EU Central (Frankfurt)",
    subtitle: "Low-latency DACH",
  },
  {
    value: "ap-northeast",
    label: "Asia Pacific (Tokyo)",
    subtitle: "East Asia edge",
  },
  {
    value: "ap-southeast",
    label: "Asia Pacific (Singapore)",
    subtitle: "SEA hub",
  },
] as const

const THREE_WAY_MAP = {
  base: "drawer",
  sm: "sheet",
  lg: "select",
} as const

describe("SysthemeSelect in real Chromium", () => {
  it("preserves closed SysthemeSelectValue parity, select-trigger-glyph, alignItemWithTrigger, zero-warning hydration, and blocks open on disabled/readOnly across all 3 Surfaces", async () => {
    // 1. Zero-warning client hydration check on closed trigger
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    await page.viewport(1280, 800)
    const hydrationTree = (
      <ResponsiveProvider ssrBreakpoint="lg">
        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          items={REGIONS}
          defaultValue="eu-west"
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger aria-label="Hydration region">
            <SysthemeSelectValue placeholder="Choose region" />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectGroup>
              {REGIONS.map((region) => (
                <SysthemeSelectItem key={region.value} value={region.value}>
                  {region.label}
                </SysthemeSelectItem>
              ))}
            </SysthemeSelectGroup>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </ResponsiveProvider>
    )

    const host = document.createElement("div")
    document.body.appendChild(host)
    host.innerHTML = renderToString(hydrationTree)
    const root = hydrateRoot(host, hydrationTree)
    await nextFrames(4)
    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
    expect(host.querySelector('[data-slot="select-value"]')?.textContent).toBe(
      "EU West (Dublin)",
    )
    root.unmount()
    host.remove()

    // 2. Closed/unmounted SysthemeSelectValue parity + Native Surface glyph & alignItemWithTrigger
    const view = await render(
      <main className="flex flex-col gap-4 p-20">
        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          items={REGIONS}
          defaultValue="eu-west"
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger
            data-testid="active-trigger"
            aria-label="Primary region"
          >
            <SysthemeSelectValue placeholder="Choose region" />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent alignItemWithTrigger={true}>
            <SysthemeSelectHeader>
              <SysthemeSelectTitle>Select region</SysthemeSelectTitle>
            </SysthemeSelectHeader>
            <SysthemeSelectScrollUpButton />
            <SysthemeSelectGroup>
              <SysthemeSelectLabel>Regions</SysthemeSelectLabel>
              {REGIONS.map((region) => (
                <SysthemeSelectItem
                  key={region.value}
                  value={region.value}
                  disabled={"disabled" in region ? region.disabled : false}
                >
                  {region.label}
                </SysthemeSelectItem>
              ))}
            </SysthemeSelectGroup>
            <SysthemeSelectScrollDownButton />
          </SysthemeSelectContent>
        </SysthemeSelect>

        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          items={REGIONS}
          defaultValue="us-east"
          readOnly
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger
            data-testid="readonly-trigger"
            aria-label="Readonly region"
          >
            <SysthemeSelectValue />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectGroup>
              <SysthemeSelectItem value="us-east">US East</SysthemeSelectItem>
            </SysthemeSelectGroup>
          </SysthemeSelectContent>
        </SysthemeSelect>

        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          items={REGIONS}
          defaultValue="us-east"
          disabled
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger
            data-testid="disabled-trigger"
            aria-label="Disabled region"
          >
            <SysthemeSelectValue />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectGroup>
              <SysthemeSelectItem value="us-east">US East</SysthemeSelectItem>
            </SysthemeSelectGroup>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </main>,
    )

    // Verify all 3 Surfaces: "select" (1280), "sheet" (700), "drawer" (390)
    for (const { width, surface } of [
      { width: 1280, surface: "select" },
      { width: 700, surface: "sheet" },
      { width: 390, surface: "drawer" },
    ] as const) {
      await page.viewport(width, 800)
      const activeTrigger = page.getByTestId("active-trigger")
      await expect
        .element(activeTrigger)
        .toHaveAttribute("data-surface", surface)

      // Closed value parity across all 3 Surfaces
      const valueEl = activeTrigger
        .element()
        .querySelector('[data-slot="select-value"]')
      expect(valueEl?.textContent).toBe("EU West (Dublin)")
      // Preserved trigger chevron icon
      expect(activeTrigger.element().querySelector("svg")).not.toBeNull()

      // Guard Base UI 1.9.0 `readonly-select-opens` & disabled across ALL 3 Surfaces
      const readonlyTrigger = page.getByTestId("readonly-trigger")
      await expect
        .element(readonlyTrigger)
        .toHaveAttribute("aria-readonly", "true")
      await readonlyTrigger.click()
      await nextFrames(3)
      await expect
        .element(readonlyTrigger)
        .toHaveAttribute("aria-expanded", "false")
      expect(document.querySelector('[role="listbox"]')).toBeNull()

      const disabledTrigger = page.getByTestId("disabled-trigger")
      await expect.element(disabledTrigger).toBeDisabled()
      await disabledTrigger.click({ force: true })
      await nextFrames(3)
      await expect
        .element(disabledTrigger)
        .toHaveAttribute("aria-expanded", "false")
      expect(document.querySelector('[role="listbox"]')).toBeNull()

      // Open active select and verify surface + axe
      await activeTrigger.click()
      const listbox = page.getByRole("listbox")
      await expect.element(listbox).toBeVisible()

      if (surface === "select") {
        // Verify alignItemWithTrigger preserved on Native Surface
        const popup = document.querySelector('[data-slot="select-content"]')
        expect(popup).not.toBeNull()
        expect(popup?.getAttribute("data-align-trigger")).toBe("true")
        // Verify items omit content-visibility: auto on Native Surface
        const firstOption = document.querySelector('[role="option"]')
        expect(firstOption).not.toBeNull()
        expect(
          getComputedStyle(firstOption as Element).contentVisibility,
        ).not.toBe("auto")
      } else if (surface === "drawer") {
        // Verify host Drawer is mounted and NO Base UI Select popup is mounted inside Drawer
        expect(
          document.querySelector('[data-slot="drawer-popup"]'),
        ).not.toBeNull()
        expect(
          document.querySelector('[data-slot="select-content"]'),
        ).toBeNull()
      } else {
        // Verify host Sheet is mounted and NO Base UI Select popup is mounted inside Sheet
        expect(
          document.querySelector('[data-slot="sheet-content"]'),
        ).not.toBeNull()
        expect(
          document.querySelector('[data-slot="select-content"]'),
        ).toBeNull()
      }

      const axeResults =
        surface === "select"
          ? await runAxe(document.body, {
              rules: { region: { enabled: false } },
            })
          : await runAxe(document.body)
      expect(axeResults.violations).toEqual([])

      if (surface !== "select") {
        // Mounted SysthemeSelectTitle supersedes fallback aria-label="Select an option"
        const dialog = page.getByRole("dialog", { name: "Select region" })
        await expect.element(dialog).toBeVisible()
        expect(dialog.element().getAttribute("aria-label")).toBeNull()
      }

      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => activeTrigger.element().getAttribute("aria-expanded"), {
          timeout: 2000,
        })
        .toBe("false")
    }

    await view.unmount()
  })

  it("supports adapted WAI-ARIA listbox keyboard navigation, 500ms typeahead on label, roving tabIndex to Footer, touch-safe initialFocus, and finalFocus restoration", async () => {
    await page.viewport(390, 844)
    const onValueChange = vi.fn()

    const MANY_ITEMS = Array.from({ length: 24 }, (_, idx) => ({
      value: `item-${idx}`,
      label:
        idx === 15
          ? "Zurich Cluster"
          : idx === 1
            ? "Disabled Option"
            : `Cluster ${String(idx).padStart(2, "0")}`,
      disabled: idx === 1,
    }))

    const view = await render(
      <div className="p-4">
        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          multiple
          items={MANY_ITEMS}
          defaultValue={["item-0"]}
          onValueChange={onValueChange}
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger data-testid="kb-trigger" aria-label="Clusters">
            <SysthemeSelectValue placeholder="Choose clusters" />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectHeader>
              <SysthemeSelectTitle>Select clusters</SysthemeSelectTitle>
              <SysthemeSelectDescription>
                Use arrows or typeahead to navigate.
              </SysthemeSelectDescription>
            </SysthemeSelectHeader>
            <SysthemeSelectGroup>
              {MANY_ITEMS.map((item) => (
                <SysthemeSelectItem
                  key={item.value}
                  value={item.value}
                  label={item.label}
                  disabled={item.disabled}
                >
                  {item.label}
                </SysthemeSelectItem>
              ))}
            </SysthemeSelectGroup>
            <SysthemeSelectSeparator />
            <SysthemeSelectFooter>
              <SysthemeSelectClear />
              <SysthemeSelectReset />
              <SysthemeSelectCancel />
              <SysthemeSelectApply />
            </SysthemeSelectFooter>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </div>,
    )

    // 1. Touch open -> createTouchSafeInitialFocus focuses popup (not an option)
    const triggerEl = page.getByTestId("kb-trigger").element() as HTMLElement
    await dispatchTouchTap(triggerEl)
    await expect.element(page.getByRole("listbox")).toBeVisible()
    await nextFrames(4)
    const drawerPopup = document.querySelector(
      '[data-slot="drawer-popup"]',
    ) as HTMLElement
    expect(drawerPopup).not.toBeNull()
    expect(document.activeElement).toBe(drawerPopup)

    // Close and reset touch emulation for keyboard open
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => triggerEl.getAttribute("aria-expanded"), { timeout: 2000 })
      .toBe("false")
    await resetEmulation()

    // 2. Keyboard open -> focuses selected option ("Cluster 00")
    triggerEl.focus()
    await userEvent.keyboard("{Enter}")
    await expect.element(page.getByRole("listbox")).toBeVisible()
    await expect
      .poll(() => document.activeElement?.textContent?.trim(), {
        timeout: 2000,
      })
      .toBe("Cluster 00")

    // Only 1 option has tabIndex="0" (roving tabIndex)
    const tabZeroOptions = document.querySelectorAll(
      '[role="option"][tabindex="0"]',
    )
    expect(tabZeroOptions.length).toBe(1)

    // ArrowDown skips disabled item-1 and lands on item-2 ("Cluster 02")
    await userEvent.keyboard("{ArrowDown}")
    expect(document.activeElement?.textContent?.trim()).toBe("Cluster 02")

    // ArrowUp skips disabled item-1 and returns to item-0 ("Cluster 00")
    await userEvent.keyboard("{ArrowUp}")
    expect(document.activeElement?.textContent?.trim()).toBe("Cluster 00")

    // End jumps to last option ("Cluster 23")
    await userEvent.keyboard("{End}")
    expect(document.activeElement?.textContent?.trim()).toBe("Cluster 23")

    // Home jumps to first option ("Cluster 00")
    await userEvent.keyboard("{Home}")
    expect(document.activeElement?.textContent?.trim()).toBe("Cluster 00")

    // PageDown jumps ~10 enabled options forward
    await userEvent.keyboard("{PageDown}")
    expect(document.activeElement?.textContent?.trim()).toBe("Cluster 11")

    // PageUp jumps back to first enabled option
    await userEvent.keyboard("{PageUp}")
    expect(document.activeElement?.textContent?.trim()).toBe("Cluster 00")

    // 500ms typeahead on `label` ("zu" -> "Zurich Cluster")
    await userEvent.keyboard("zu")
    expect(document.activeElement?.textContent?.trim()).toBe("Zurich Cluster")

    // Space toggles selection in staged multi-select (does NOT commit yet!)
    // Wait for typeahead 500ms buffer to clear so Space activates selection
    await new Promise((resolve) => setTimeout(resolve, 560))
    await userEvent.keyboard(" ")
    expect(document.activeElement?.getAttribute("aria-selected")).toBe("true")
    expect(onValueChange).not.toHaveBeenCalled()

    // Trigger value MUST still show committedValue ("Cluster 00"), never Staged Draft
    expect(
      triggerEl.querySelector('[data-slot="select-value"]')?.textContent,
    ).toBe("Cluster 00")

    // Tab leaves listbox directly to Footer controls (roving tabIndex)
    await userEvent.keyboard("{Tab}")
    expect(document.activeElement?.getAttribute("data-slot")).toBe(
      "selection-commit-clear",
    )

    // Click Apply -> commits once, closes, and restores finalFocus to trigger!
    const applyBtn = document.querySelector(
      '[data-slot="selection-commit-apply"]',
    ) as HTMLButtonElement
    await userEvent.click(applyBtn)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(["item-0", "item-15"])

    await expect
      .poll(() => triggerEl.getAttribute("aria-expanded"), { timeout: 2000 })
      .toBe("false")
    await expect
      .poll(() => document.activeElement, { timeout: 2000 })
      .toBe(triggerEl)
    expect(
      triggerEl.querySelector('[data-slot="select-value"]')?.textContent,
    ).toBe("Cluster 00, Zurich Cluster")

    await view.unmount()
  })

  it("supports Selection Commit cycles: 1-tap single close, multi Staged Draft on Drawer/Sheet, and opt-in commitMode='staged' on Native Surface canceling item-press", async () => {
    // 1. 1-tap single close on Drawer
    await page.viewport(390, 844)
    const onSingleChange = vi.fn()
    const singleView = await render(
      <SysthemeSelect
        responsive={THREE_WAY_MAP}
        items={REGIONS}
        onValueChange={onSingleChange}
        sheetSurface={sheetSurface}
      >
        <SysthemeSelectTrigger
          data-testid="single-trigger"
          aria-label="Single region"
        >
          <SysthemeSelectValue placeholder="Pick region" />
        </SysthemeSelectTrigger>
        <SysthemeSelectContent>
          <SysthemeSelectGroup>
            {REGIONS.map((r) => (
              <SysthemeSelectItem
                key={r.value}
                value={r.value}
                disabled={"disabled" in r ? r.disabled : false}
              >
                {r.label}
              </SysthemeSelectItem>
            ))}
          </SysthemeSelectGroup>
          <SysthemeSelectFooter />
        </SysthemeSelectContent>
      </SysthemeSelect>,
    )

    await page.getByTestId("single-trigger").click()
    await expect.element(page.getByRole("listbox")).toBeVisible()
    // Footer auto-hides in immediate mode
    expect(
      document.querySelector('[data-slot="selection-commit-footer"]'),
    ).toBeNull()
    await page.getByRole("option", { name: "EU West (Dublin)" }).click()
    expect(onSingleChange).toHaveBeenCalledTimes(1)
    expect(onSingleChange).toHaveBeenLastCalledWith("eu-west")
    await expect
      .poll(
        () =>
          page
            .getByTestId("single-trigger")
            .element()
            .getAttribute("aria-expanded"),
        { timeout: 2000 },
      )
      .toBe("false")
    await singleView.unmount()

    // 2. Multiple Staged Draft on Sheet (700px) with Clear/Reset/Cancel/Apply
    await page.viewport(700, 800)
    const onSheetMultiChange = vi.fn()
    const sheetMultiView = await render(
      <main className="p-6">
        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          multiple
          items={REGIONS}
          defaultValue={["us-east"]}
          onValueChange={onSheetMultiChange}
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger
            data-testid="sheet-multi-trigger"
            aria-label="Sheet regions"
          >
            <SysthemeSelectValue placeholder="Pick regions" />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectGroup>
              {REGIONS.map((r) => (
                <SysthemeSelectItem
                  key={r.value}
                  value={r.value}
                  disabled={"disabled" in r ? r.disabled : false}
                >
                  {r.label}
                </SysthemeSelectItem>
              ))}
            </SysthemeSelectGroup>
            <SysthemeSelectFooter>
              <SysthemeSelectClear />
              <SysthemeSelectReset />
              <SysthemeSelectCancel />
              <SysthemeSelectApply />
            </SysthemeSelectFooter>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </main>,
    )

    const sheetTrigger = page.getByTestId("sheet-multi-trigger")
    await sheetTrigger.click()
    await expect.element(page.getByRole("listbox")).toBeVisible()
    // Without SysthemeSelectTitle, fallback aria-label="Select an option" names the dialog
    const untitledDialog = page.getByRole("dialog", {
      name: "Select an option",
    })
    await expect.element(untitledDialog).toBeVisible()
    expect((await runAxe(document.body)).violations).toEqual([])

    await page.getByRole("option", { name: "EU Central (Frankfurt)" }).click()
    expect(onSheetMultiChange).not.toHaveBeenCalled()
    expect(
      sheetTrigger.element().querySelector('[data-slot="select-value"]')
        ?.textContent,
    ).toBe("US East (N. Virginia)")

    const sheetApply = document.querySelector(
      '[data-slot="selection-commit-apply"]',
    ) as HTMLButtonElement
    await userEvent.click(sheetApply)
    expect(onSheetMultiChange).toHaveBeenCalledTimes(1)
    expect(onSheetMultiChange).toHaveBeenLastCalledWith([
      "us-east",
      "eu-central",
    ])
    await expect
      .poll(() => sheetTrigger.element().getAttribute("aria-expanded"), {
        timeout: 2000,
      })
      .toBe("false")
    await sheetMultiView.unmount()

    // 3. Opt-in commitMode="staged" on Native Surface ("select"): cancels item-press until Apply
    await page.viewport(1280, 800)
    const onStagedNativeChange = vi.fn()
    const stagedNativeView = await render(
      <main className="p-20">
        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          commitMode="staged"
          items={REGIONS}
          defaultValue="us-east"
          onValueChange={onStagedNativeChange}
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger
            data-testid="staged-native-trigger"
            aria-label="Staged native region"
          >
            <SysthemeSelectValue />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectGroup>
              {REGIONS.map((r) => (
                <SysthemeSelectItem
                  key={r.value}
                  value={r.value}
                  disabled={"disabled" in r ? r.disabled : false}
                >
                  {r.label}
                </SysthemeSelectItem>
              ))}
            </SysthemeSelectGroup>
            <SysthemeSelectFooter>
              <SysthemeSelectCancel />
              <SysthemeSelectApply />
            </SysthemeSelectFooter>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </main>,
    )

    const nativeTrigger = page.getByTestId("staged-native-trigger")
    await nativeTrigger.click()
    await expect.element(page.getByRole("listbox")).toBeVisible()

    // Click another item -> stays OPEN (item-press canceled), does NOT commit yet!
    await page.getByRole("option", { name: "Asia Pacific (Tokyo)" }).click()
    await nextFrames(4)
    expect(onStagedNativeChange).not.toHaveBeenCalled()
    await expect.element(nativeTrigger).toHaveAttribute("aria-expanded", "true")
    expect(
      nativeTrigger.element().querySelector('[data-slot="select-value"]')
        ?.textContent,
    ).toBe("US East (N. Virginia)")

    // Verify axe passes with Footer portaled outside role="listbox" on Native Surface
    const stagedNativeAxe = await runAxe(document.body, {
      rules: { region: { enabled: false } },
    })
    expect(stagedNativeAxe.violations).toEqual([])

    // Click Apply -> commits once and closes
    const applyBtn = document.querySelector(
      '[data-slot="selection-commit-apply"]',
    ) as HTMLButtonElement
    expect(applyBtn).not.toBeNull()
    await userEvent.click(applyBtn)
    expect(onStagedNativeChange).toHaveBeenCalledTimes(1)
    expect(onStagedNativeChange).toHaveBeenLastCalledWith("ap-northeast")
    await expect
      .poll(() => nativeTrigger.element().getAttribute("aria-expanded"), {
        timeout: 2000,
      })
      .toBe("false")
    expect(
      nativeTrigger.element().querySelector('[data-slot="select-value"]')
        ?.textContent,
    ).toBe("Asia Pacific (Tokyo)")

    await stagedNativeView.unmount()
  })

  it("supports rich rows (>= 48px min-h-12), 100-item scrollIntoView with content-visibility: auto, and Drawer scroll/swipe arbitration", async () => {
    await page.viewport(390, 640)
    const HUNDRED_ITEMS = Array.from({ length: 100 }, (_, i) => ({
      value: `opt-${i}`,
      label:
        i === 88
          ? "Target Eighty-Eight"
          : `Option ${String(i).padStart(3, "0")}`,
      description: `Detailed subtitle for option ${i}`,
    }))

    const view = await render(
      <SysthemeSelect
        responsive={THREE_WAY_MAP}
        items={HUNDRED_ITEMS}
        sheetSurface={sheetSurface}
      >
        <SysthemeSelectTrigger
          data-testid="rich-trigger"
          aria-label="100 rich options"
        >
          <SysthemeSelectValue placeholder="Choose option" />
        </SysthemeSelectTrigger>
        <SysthemeSelectContent>
          <SysthemeSelectHeader>
            <SysthemeSelectTitle>Choose an option</SysthemeSelectTitle>
          </SysthemeSelectHeader>
          <SysthemeSelectGroup>
            {HUNDRED_ITEMS.map((item) => (
              <SysthemeSelectItem
                key={item.value}
                value={item.value}
                label={item.label}
              >
                <SysthemeSelectItemMedia>
                  <span className="flex size-7 items-center justify-center rounded-full bg-muted text-xs font-medium">
                    {item.label.slice(0, 1)}
                  </span>
                </SysthemeSelectItemMedia>
                <SysthemeSelectItemContent>
                  <SysthemeSelectItemTitle>
                    {item.label}
                  </SysthemeSelectItemTitle>
                  <SysthemeSelectItemDescription>
                    {item.description}
                  </SysthemeSelectItemDescription>
                </SysthemeSelectItemContent>
              </SysthemeSelectItem>
            ))}
          </SysthemeSelectGroup>
        </SysthemeSelectContent>
      </SysthemeSelect>,
    )

    const trigger = page.getByTestId("rich-trigger")
    await trigger.click()
    await expect.element(page.getByRole("listbox")).toBeVisible()
    await nextFrames(4)

    // Verify rich row >= 48px height and content-visibility: auto on Drawer
    const firstOption = document.querySelector('[role="option"]') as HTMLElement
    expect(firstOption.getBoundingClientRect().height).toBeGreaterThanOrEqual(
      48,
    )
    expect(getComputedStyle(firstOption).contentVisibility).toBe("auto")

    // Typeahead jump to item 88 ("Target Eighty-Eight") triggers scrollIntoView on 100-item list
    firstOption.focus()
    await userEvent.keyboard("tar")
    await nextFrames(4)
    const scrollBody = document.querySelector(
      '[data-slot="responsive-picker-scroll-body"]',
    ) as HTMLElement
    expect(scrollBody).not.toBeNull()
    expect(document.activeElement?.textContent).toContain("Target Eighty-Eight")
    expect(scrollBody.scrollTop).toBeGreaterThan(0)

    // Scroll/swipe arbitration: dragging DOWN inside scrollBody when scrollTop > 0 scrolls content instead of dismissing Drawer!
    const drawerPopup = document.querySelector(
      '[data-slot="drawer-popup"]',
    ) as HTMLElement
    // eslint-disable-next-line no-restricted-syntax -- intentional fixed-distance non-dismissal drag while scrollTop > 0
    await dispatchTouchDrag(scrollBody, 0, 160, {
      enableTouch: true,
      maxStartYOffset: 120,
      settleFrames: 0,
    })
    await nextFrames(6)
    await expect.element(trigger).toHaveAttribute("aria-expanded", "true")

    // Now return to top (scrollTop = 0) and swipe down on Drawer header -> dismisses Drawer!
    scrollBody.scrollTop = 0
    await nextFrames(2)
    await dispatchVerticalSwipeDismiss(drawerPopup, {
      enableTouch: true,
      maxStartYOffset: 24,
    })
    await expect
      .poll(() => trigger.element().getAttribute("aria-expanded"), {
        timeout: 2500,
      })
      .toBe("false")

    await view.unmount()
  })

  it("provides full HTML <form> and <Field> parity on adapted Surfaces: single & multiple FormData, required focus redirect, passive reset, and id/aria-invalid", async () => {
    await page.viewport(390, 844)

    function AdaptedFormHarness() {
      const [submitted, setSubmitted] = useState<string>("")
      const [invalid, setInvalid] = useState<boolean>(true)

      return (
        <form
          data-testid="select-form"
          onSubmit={(event) => {
            event.preventDefault()
            const formData = new FormData(event.currentTarget)
            const single = String(formData.get("primary_region") ?? "")
            const multi = formData.getAll("backup_regions").join(",")
            setSubmitted(`single=${single}|multi=${multi}`)
          }}
        >
          <Field.Root invalid={invalid}>
            <Field.Label htmlFor="primary-region-field">
              Primary Region
            </Field.Label>
            <SysthemeSelect
              id="primary-region-field"
              name="primary_region"
              required
              responsive={THREE_WAY_MAP}
              items={REGIONS}
              onValueChange={(val) => {
                if (val !== null) {
                  setInvalid(false)
                }
              }}
              sheetSurface={sheetSurface}
            >
              <SysthemeSelectTrigger
                data-testid="form-single-trigger"
                aria-invalid={invalid || undefined}
              >
                <SysthemeSelectValue placeholder="Choose primary" />
              </SysthemeSelectTrigger>
              <SysthemeSelectContent>
                <SysthemeSelectGroup>
                  {REGIONS.map((r) => (
                    <SysthemeSelectItem
                      key={r.value}
                      value={r.value}
                      disabled={"disabled" in r ? r.disabled : false}
                    >
                      {r.label}
                    </SysthemeSelectItem>
                  ))}
                </SysthemeSelectGroup>
              </SysthemeSelectContent>
            </SysthemeSelect>
          </Field.Root>

          <SysthemeSelect
            name="backup_regions"
            multiple
            defaultValue={["us-east"]}
            responsive={THREE_WAY_MAP}
            items={REGIONS}
            sheetSurface={sheetSurface}
          >
            <SysthemeSelectTrigger
              data-testid="form-multi-trigger"
              aria-label="Backup regions"
            >
              <SysthemeSelectValue placeholder="Choose backups" />
            </SysthemeSelectTrigger>
            <SysthemeSelectContent>
              <SysthemeSelectGroup>
                {REGIONS.map((r) => (
                  <SysthemeSelectItem
                    key={r.value}
                    value={r.value}
                    disabled={"disabled" in r ? r.disabled : false}
                  >
                    {r.label}
                  </SysthemeSelectItem>
                ))}
              </SysthemeSelectGroup>
              <SysthemeSelectFooter />
            </SysthemeSelectContent>
          </SysthemeSelect>

          <button type="submit" data-testid="submit-btn">
            Submit
          </button>
          <button type="reset" data-testid="reset-btn">
            Reset
          </button>
          <output data-testid="form-output">{submitted}</output>
        </form>
      )
    }

    const view = await render(<AdaptedFormHarness />)

    const singleTrigger = page.getByTestId("form-single-trigger")
    const multiTrigger = page.getByTestId("form-multi-trigger")

    // Verify <Field> id and aria-invalid forwarding
    await expect
      .element(singleTrigger)
      .toHaveAttribute("id", "primary-region-field")
    await expect.element(singleTrigger).toHaveAttribute("aria-invalid", "true")

    // Clicking <Field.Label htmlFor="primary-region-field"> activates/focuses trigger
    await page.getByText("Primary Region").click()
    await expect.element(page.getByRole("listbox")).toBeVisible()
    await userEvent.keyboard("{Escape}")
    await expect
      .poll(() => singleTrigger.element().getAttribute("aria-expanded"), {
        timeout: 2000,
      })
      .toBe("false")

    // Submitting with empty required select blocks submission and redirects focus to trigger!
    await page.getByTestId("submit-btn").click()
    await nextFrames(3)
    expect(page.getByTestId("form-output").element().textContent).toBe("")
    expect(document.activeElement).toBe(singleTrigger.element())

    // Pick single value (1-tap close)
    await singleTrigger.click()
    await page.getByRole("option", { name: "EU West (Dublin)" }).click()
    await expect
      .poll(() => singleTrigger.element().getAttribute("aria-expanded"), {
        timeout: 2000,
      })
      .toBe("false")
    await expect
      .element(singleTrigger)
      .not.toHaveAttribute("aria-invalid", "true")

    // Pick additional multiple value and Apply
    await multiTrigger.click()
    await page.getByRole("option", { name: "Asia Pacific (Tokyo)" }).click()
    const applyBtn = document.querySelector(
      '[data-slot="selection-commit-apply"]',
    ) as HTMLButtonElement
    await userEvent.click(applyBtn)
    await expect
      .poll(() => multiTrigger.element().getAttribute("aria-expanded"), {
        timeout: 2000,
      })
      .toBe("false")

    // Submit form -> FormData includes both single and FormData.getAll multiple entries!
    await page.getByTestId("submit-btn").click()
    await expect
      .element(page.getByTestId("form-output"))
      .toHaveTextContent("single=eu-west|multi=us-east,ap-northeast")

    // Native <form> reset -> restores uncontrolled values to defaults (null and ["us-east"])
    await page.getByTestId("reset-btn").click()
    await nextFrames(3)
    expect(
      singleTrigger.element().querySelector('[data-slot="select-value"]')
        ?.textContent,
    ).toBe("Choose primary")
    expect(
      multiTrigger.element().querySelector('[data-slot="select-value"]')
        ?.textContent,
    ).toBe("US East (N. Virginia)")

    // Verify FormData after reset matches restored defaults
    const formEl = page.getByTestId("select-form").element() as HTMLFormElement
    const resetData = new FormData(formEl)
    expect(resetData.get("primary_region")).toBe("")
    expect(resetData.getAll("backup_regions")).toEqual(["us-east"])

    await view.unmount()
  })

  it("renders SysthemeSelectDemo cleanly with zero axe violations and working form submission", async () => {
    await page.viewport(390, 844)
    const view = await render(
      <main className="p-4">
        <SysthemeSelectDemo />
      </main>,
    )

    await expect
      .element(page.getByText("Primary deployment region"))
      .toBeVisible()
    await expect.element(page.getByText("EU West (Dublin)")).toBeVisible()
    await expect
      .element(page.getByText("US East (N. Virginia), Asia Pacific (Tokyo)"))
      .toBeVisible()

    const demoAxe = await runAxe()
    expect(demoAxe.violations).toEqual([])

    await page.getByRole("button", { name: "Save topology" }).click()
    await expect
      .element(page.getByRole("status"))
      .toHaveTextContent(
        "Primary: EU West (Dublin) · Replicas: US East (N. Virginia), Asia Pacific (Tokyo) · Failover: Warm standby (sub-minute RTO)",
      )

    await view.unmount()
  })

  it("names adapted role='listbox' from mounted SysthemeSelectTitle via aria-labelledby on Drawer and Sheet (STD-6/SPEC-2)", async () => {
    function TitledSelectHarness() {
      return (
        <main className="p-4">
          <SysthemeSelect
            defaultValue="eu-west"
            items={{
              "us-east": "US East (N. Virginia)",
              "eu-west": "EU West (Dublin)",
            }}
            responsive={{ base: "drawer", sm: "sheet", lg: "select" }}
            sheetSurface={sheetSurface}
          >
            <SysthemeSelectTrigger data-testid="titled-select-trigger">
              <SysthemeSelectValue placeholder="Choose region" />
            </SysthemeSelectTrigger>
            <SysthemeSelectContent>
              <SysthemeSelectHeader>
                <SysthemeSelectTitle>
                  Choose deployment region
                </SysthemeSelectTitle>
              </SysthemeSelectHeader>
              <SysthemeSelectItem value="us-east">
                US East (N. Virginia)
              </SysthemeSelectItem>
              <SysthemeSelectItem value="eu-west">
                EU West (Dublin)
              </SysthemeSelectItem>
            </SysthemeSelectContent>
          </SysthemeSelect>
        </main>
      )
    }

    await page.viewport(390, 844)
    const view = await render(<TitledSelectHarness />)

    await page.getByTestId("titled-select-trigger").click()
    const drawerListbox = page.getByRole("listbox", {
      name: "Choose deployment region",
    })
    await expect.element(drawerListbox).toBeVisible()
    expect(drawerListbox.element().getAttribute("aria-labelledby")).toBeTruthy()
    expect(drawerListbox.element().hasAttribute("aria-label")).toBe(false)

    // Resize to Sheet and verify listbox remains named by SysthemeSelectTitle.
    await page.viewport(700, 900)
    const sheetListbox = page.getByRole("listbox", {
      name: "Choose deployment region",
    })
    await expect.element(sheetListbox).toBeVisible()
    expect(sheetListbox.element().getAttribute("aria-labelledby")).toBeTruthy()
    expect(sheetListbox.element().hasAttribute("aria-label")).toBe(false)

    await view.unmount()
  })

  it("forwards SysthemeSelectValue render prop on native 'select' surface (SPEC-8)", async () => {
    await page.viewport(1280, 900)
    const view = await render(
      <main className="p-4">
        <SysthemeSelect
          defaultValue="eu-west"
          items={{
            "us-east": "US East (N. Virginia)",
            "eu-west": "EU West (Dublin)",
          }}
          responsive={{ base: "drawer", lg: "select" }}
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger data-testid="render-prop-trigger">
            <SysthemeSelectValue
              placeholder="Choose region"
              render={<strong data-testid="custom-native-value" />}
            />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectItem value="us-east">
              US East (N. Virginia)
            </SysthemeSelectItem>
            <SysthemeSelectItem value="eu-west">
              EU West (Dublin)
            </SysthemeSelectItem>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </main>,
    )

    const customValue = page.getByTestId("custom-native-value")
    await expect.element(customValue).toBeVisible()
    expect(customValue.element().tagName.toLowerCase()).toBe("strong")
    await expect.element(customValue).toHaveTextContent("EU West (Dublin)")

    await view.unmount()
  })

  it("never hijacks typing or navigation keys inside portaled SysthemeSelectHeader or SysthemeSelectFooter inputs on Drawer and Sheet", async () => {
    for (const { width, surface } of [
      { width: 390, surface: "drawer" },
      { width: 700, surface: "sheet" },
    ] as const) {
      await page.viewport(width, 844)
      const onValueChange = vi.fn()

      const view = await render(
        <main className="p-4">
          <SysthemeSelect
            responsive={THREE_WAY_MAP}
            items={REGIONS}
            defaultValue="us-east"
            onValueChange={onValueChange}
            sheetSurface={sheetSurface}
          >
            <SysthemeSelectTrigger
              data-testid={`portal-input-trigger-${surface}`}
              aria-label="Region"
            >
              <SysthemeSelectValue placeholder="Choose region" />
            </SysthemeSelectTrigger>
            <SysthemeSelectContent>
              <SysthemeSelectHeader>
                <SysthemeSelectTitle>Choose region</SysthemeSelectTitle>
                <input
                  type="text"
                  data-testid={`header-input-${surface}`}
                  aria-label="Header notes"
                  data-base-ui-swipe-ignore=""
                />
              </SysthemeSelectHeader>
              <SysthemeSelectGroup>
                {REGIONS.map((region) => (
                  <SysthemeSelectItem
                    key={region.value}
                    value={region.value}
                    label={region.label}
                    disabled={"disabled" in region ? region.disabled : false}
                  >
                    {region.label}
                  </SysthemeSelectItem>
                ))}
              </SysthemeSelectGroup>
              <SysthemeSelectFooter visibility="always">
                <input
                  type="text"
                  data-testid={`footer-input-${surface}`}
                  aria-label="Footer notes"
                  data-base-ui-swipe-ignore=""
                />
              </SysthemeSelectFooter>
            </SysthemeSelectContent>
          </SysthemeSelect>
        </main>,
      )

      const trigger = page.getByTestId(`portal-input-trigger-${surface}`)
      await expect.element(trigger).toHaveAttribute("data-surface", surface)
      await trigger.click()
      await expect.element(page.getByRole("listbox")).toBeVisible()
      expect((await runAxe(document.body)).violations).toEqual([])

      const headerInput = page
        .getByTestId(`header-input-${surface}`)
        .element() as HTMLInputElement
      headerInput.focus()
      await userEvent.keyboard("eu west")
      await userEvent.keyboard(
        "{ArrowDown}{ArrowUp}{Home}{End}{PageDown}{PageUp}{Enter}",
      )
      expect(document.activeElement).toBe(headerInput)
      expect(headerInput.value).toBe("eu west")
      expect(onValueChange).not.toHaveBeenCalled()

      const footerInput = page
        .getByTestId(`footer-input-${surface}`)
        .element() as HTMLInputElement
      footerInput.focus()
      await userEvent.keyboard("ap north ")
      await userEvent.keyboard(
        "{ArrowDown}{ArrowUp}{Home}{End}{PageDown}{PageUp}{Enter}",
      )
      expect(document.activeElement).toBe(footerInput)
      expect(footerInput.value).toBe("ap north ")
      expect(onValueChange).not.toHaveBeenCalled()

      // Listbox keyboard navigation still works when an option inside the listbox is focused.
      const firstOption = document.querySelector(
        '[role="option"]',
      ) as HTMLElement
      firstOption.focus()
      await userEvent.keyboard("{ArrowDown}")
      expect(document.activeElement?.textContent?.trim()).toBe(
        "EU West (Dublin)",
      )

      await view.unmount()
    }
  })

  it("honors React-delegated <form onReset={(e) => e.preventDefault()}> on Drawer and Sheet while unprevented reset still restores defaultValue", async () => {
    for (const { width, surface } of [
      { width: 390, surface: "drawer" },
      { width: 700, surface: "sheet" },
    ] as const) {
      await page.viewport(width, 844)

      function PreventableResetHarness() {
        const [preventReset, setPreventReset] = useState(true)

        return (
          <main className="p-4">
            <form
              data-testid={`reset-form-${surface}`}
              onReset={(event) => {
                if (preventReset) {
                  event.preventDefault()
                }
              }}
            >
              <SysthemeSelect
                name="primary_region"
                defaultValue="us-east"
                responsive={THREE_WAY_MAP}
                items={REGIONS}
                sheetSurface={sheetSurface}
              >
                <SysthemeSelectTrigger
                  data-testid={`reset-trigger-${surface}`}
                  aria-label="Region"
                >
                  <SysthemeSelectValue placeholder="Choose region" />
                </SysthemeSelectTrigger>
                <SysthemeSelectContent>
                  <SysthemeSelectGroup>
                    {REGIONS.map((region) => (
                      <SysthemeSelectItem
                        key={region.value}
                        value={region.value}
                        disabled={
                          "disabled" in region ? region.disabled : false
                        }
                      >
                        {region.label}
                      </SysthemeSelectItem>
                    ))}
                  </SysthemeSelectGroup>
                </SysthemeSelectContent>
              </SysthemeSelect>

              <button
                type="button"
                data-testid={`allow-reset-${surface}`}
                onClick={() => setPreventReset(false)}
              >
                Allow reset
              </button>
              <button type="reset" data-testid={`trigger-reset-${surface}`}>
                Reset
              </button>
            </form>
          </main>
        )
      }

      const view = await render(<PreventableResetHarness />)
      const formEl = page
        .getByTestId(`reset-form-${surface}`)
        .element() as HTMLFormElement
      const trigger = page.getByTestId(`reset-trigger-${surface}`)

      await expect.element(trigger).toHaveAttribute("data-surface", surface)

      // Change selection from default "us-east" to "eu-west".
      await trigger.click()
      await page.getByRole("option", { name: "EU West (Dublin)" }).click()
      await expect
        .poll(() => trigger.element().getAttribute("aria-expanded"), {
          timeout: 2000,
        })
        .toBe("false")
      expect(
        trigger.element().querySelector('[data-slot="select-value"]')
          ?.textContent,
      ).toBe("EU West (Dublin)")
      expect(new FormData(formEl).get("primary_region")).toBe("eu-west")

      // Prevented React onReset MUST keep the selected value and submitted FormData.
      await page.getByTestId(`trigger-reset-${surface}`).click()
      await nextFrames(3)
      expect(
        trigger.element().querySelector('[data-slot="select-value"]')
          ?.textContent,
      ).toBe("EU West (Dublin)")
      expect(new FormData(formEl).get("primary_region")).toBe("eu-west")

      // Unprevented reset restores defaultValue ("us-east") and updates FormData.
      await page.getByTestId(`allow-reset-${surface}`).click()
      await page.getByTestId(`trigger-reset-${surface}`).click()
      await nextFrames(3)
      expect(
        trigger.element().querySelector('[data-slot="select-value"]')
          ?.textContent,
      ).toBe("US East (N. Virginia)")
      expect(new FormData(formEl).get("primary_region")).toBe("us-east")

      await view.unmount()
    }
  })

  it("opens controlled SysthemeSelect reliably via ArrowDown and ArrowUp on adapted Drawer and Sheet triggers", async () => {
    for (const { width, surface } of [
      { width: 390, surface: "drawer" },
      { width: 700, surface: "sheet" },
    ] as const) {
      await page.viewport(width, 844)
      const openCalls: Array<{ open: boolean; reason: string }> = []

      function ControlledKeyboardHarness() {
        const [open, setOpen] = useState(false)

        return (
          <main className="p-4">
            <SysthemeSelect
              open={open}
              onOpenChange={(nextOpen, details) => {
                openCalls.push({ open: nextOpen, reason: details.reason })
                setOpen(nextOpen)
              }}
              responsive={THREE_WAY_MAP}
              items={REGIONS}
              defaultValue="eu-west"
              sheetSurface={sheetSurface}
            >
              <SysthemeSelectTrigger
                data-testid={`controlled-kb-trigger-${surface}`}
                aria-label="Controlled region"
              >
                <SysthemeSelectValue placeholder="Choose region" />
              </SysthemeSelectTrigger>
              <SysthemeSelectContent>
                <SysthemeSelectHeader>
                  <SysthemeSelectTitle>Select region</SysthemeSelectTitle>
                </SysthemeSelectHeader>
                <SysthemeSelectGroup>
                  {REGIONS.map((region) => (
                    <SysthemeSelectItem
                      key={region.value}
                      value={region.value}
                      disabled={"disabled" in region ? region.disabled : false}
                    >
                      {region.label}
                    </SysthemeSelectItem>
                  ))}
                </SysthemeSelectGroup>
              </SysthemeSelectContent>
            </SysthemeSelect>
          </main>
        )
      }

      const view = await render(<ControlledKeyboardHarness />)
      const trigger = page.getByTestId(`controlled-kb-trigger-${surface}`)
      const triggerEl = trigger.element() as HTMLElement
      await expect.element(trigger).toHaveAttribute("data-surface", surface)

      // Open via ArrowDown
      triggerEl.focus()
      await userEvent.keyboard("{ArrowDown}")
      await expect.element(page.getByRole("listbox")).toBeVisible()
      await expect.element(trigger).toHaveAttribute("aria-expanded", "true")
      expect(openCalls[0]).toEqual({
        open: true,
        reason: "imperative-action",
      })
      await expect
        .poll(() => document.activeElement?.getAttribute("role"), {
          timeout: 2000,
        })
        .toBe("option")

      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => triggerEl.getAttribute("aria-expanded"), { timeout: 2000 })
        .toBe("false")

      // Open via ArrowUp
      triggerEl.focus()
      await userEvent.keyboard("{ArrowUp}")
      await expect.element(page.getByRole("listbox")).toBeVisible()
      await expect.element(trigger).toHaveAttribute("aria-expanded", "true")
      expect(openCalls[openCalls.length - 1]).toEqual({
        open: true,
        reason: "imperative-action",
      })

      await view.unmount()
    }
  })

  it("supports cross-Surface render on SysthemeSelectContent and SysthemeSelectTrigger and matches stock small-trigger radius across select, drawer, and sheet", async () => {
    const smallTriggerRadii: Record<string, string> = {}

    for (const { width, surface } of [
      { width: 1280, surface: "select" },
      { width: 700, surface: "sheet" },
      { width: 390, surface: "drawer" },
    ] as const) {
      await page.viewport(width, 844)

      const view = await render(
        <main className="flex flex-col gap-4 p-10">
          <SysthemeSelect
            responsive={THREE_WAY_MAP}
            items={REGIONS}
            defaultValue="eu-west"
            sheetSurface={sheetSurface}
          >
            <SysthemeSelectTrigger
              size="sm"
              aria-label={`Custom trigger ${surface}`}
              render={(props, state) => (
                <button
                  {...props}
                  data-testid={`custom-trigger-${surface}`}
                  data-state-open={String(state.open)}
                  data-state-disabled={String(state.disabled)}
                />
              )}
            >
              <SysthemeSelectValue placeholder="Choose region" />
            </SysthemeSelectTrigger>
            <SysthemeSelectContent
              render={(props, state) => (
                <section
                  {...props}
                  data-testid={`custom-content-${surface}`}
                  data-content-open={String(state.open)}
                  data-content-transition={state.transitionStatus ?? "idle"}
                />
              )}
            >
              <SysthemeSelectHeader>
                <SysthemeSelectTitle>Select region</SysthemeSelectTitle>
              </SysthemeSelectHeader>
              <SysthemeSelectGroup>
                {REGIONS.map((region) => (
                  <SysthemeSelectItem
                    key={region.value}
                    value={region.value}
                    disabled={"disabled" in region ? region.disabled : false}
                  >
                    {region.label}
                  </SysthemeSelectItem>
                ))}
              </SysthemeSelectGroup>
            </SysthemeSelectContent>
          </SysthemeSelect>

          <SysthemeSelect
            responsive={THREE_WAY_MAP}
            items={REGIONS}
            defaultValue="us-east"
            disabled
            sheetSurface={sheetSurface}
          >
            <SysthemeSelectTrigger
              aria-label={`Disabled custom trigger ${surface}`}
              render={(props, state) => (
                <button
                  {...props}
                  data-testid={`disabled-custom-trigger-${surface}`}
                  data-state-open={String(state.open)}
                  data-state-disabled={String(state.disabled)}
                />
              )}
            >
              <SysthemeSelectValue />
            </SysthemeSelectTrigger>
            <SysthemeSelectContent>
              <SysthemeSelectGroup>
                <SysthemeSelectItem value="us-east">US East</SysthemeSelectItem>
              </SysthemeSelectGroup>
            </SysthemeSelectContent>
          </SysthemeSelect>
        </main>,
      )

      const trigger = page.getByTestId(`custom-trigger-${surface}`)
      await expect.element(trigger).toHaveAttribute("data-surface", surface)
      await expect.element(trigger).toHaveAttribute("data-state-open", "false")
      await expect
        .element(trigger)
        .toHaveAttribute("data-state-disabled", "false")

      smallTriggerRadii[surface] = getComputedStyle(
        trigger.element(),
      ).borderRadius

      const disabledTrigger = page.getByTestId(
        `disabled-custom-trigger-${surface}`,
      )
      await expect
        .element(disabledTrigger)
        .toHaveAttribute("data-state-disabled", "true")
      await expect
        .element(disabledTrigger)
        .toHaveAttribute("data-state-open", "false")

      await trigger.click()
      await expect.element(page.getByRole("listbox")).toBeVisible()
      await expect.element(trigger).toHaveAttribute("data-state-open", "true")

      const customContent = page.getByTestId(`custom-content-${surface}`)
      await expect.element(customContent).toBeVisible()
      expect(customContent.element().tagName.toLowerCase()).toBe("section")
      await expect
        .element(customContent)
        .toHaveAttribute("data-content-open", "true")
      expect(
        customContent.element().getAttribute("data-content-transition"),
      ).toBeTruthy()

      const axeResults =
        surface === "select"
          ? await runAxe(document.body, {
              rules: { region: { enabled: false } },
            })
          : await runAxe(document.body)
      expect(axeResults.violations).toEqual([])

      await userEvent.keyboard("{Escape}")
      await expect
        .poll(() => trigger.element().getAttribute("aria-expanded"), {
          timeout: 2000,
        })
        .toBe("false")

      await view.unmount()
    }

    expect(smallTriggerRadii.drawer).toBe(smallTriggerRadii.select)
    expect(smallTriggerRadii.sheet).toBe(smallTriggerRadii.select)
  })

  it("restores controlled resetValue on Reset in both immediate and staged modes without closing", async () => {
    await page.viewport(390, 844)
    const onValueChange = vi.fn()

    function ControlledSelectResetHarness({
      commitMode,
    }: {
      readonly commitMode: "immediate" | "staged"
    }) {
      const [selected, setSelected] = useState<string[]>(["us-east", "eu-west"])
      return (
        <main className="p-4">
          <SysthemeSelect
            responsive={THREE_WAY_MAP}
            multiple
            commitMode={commitMode}
            items={REGIONS}
            value={selected}
            resetValue={["us-east"]}
            onValueChange={(next) => {
              setSelected(next)
              onValueChange(next)
            }}
            sheetSurface={sheetSurface}
          >
            <SysthemeSelectTrigger
              data-testid={`reset-trigger-${commitMode}`}
              aria-label="Regions"
            >
              <SysthemeSelectValue placeholder="Pick regions" />
            </SysthemeSelectTrigger>
            <SysthemeSelectContent>
              <SysthemeSelectGroup>
                {REGIONS.map((r) => (
                  <SysthemeSelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SysthemeSelectItem>
                ))}
              </SysthemeSelectGroup>
              <SysthemeSelectFooter visibility="always">
                <SysthemeSelectClear />
                <SysthemeSelectReset />
                <SysthemeSelectApply />
              </SysthemeSelectFooter>
            </SysthemeSelectContent>
          </SysthemeSelect>
        </main>
      )
    }

    // Immediate mode: Reset commits resetValue immediately without closing.
    const immView = await render(
      <ControlledSelectResetHarness commitMode="immediate" />,
    )
    await page.getByTestId("reset-trigger-immediate").click()
    await expect.element(page.getByRole("listbox")).toBeVisible()
    const immReset = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-reset"]',
    )!
    expect(immReset.disabled).toBe(false)
    await userEvent.click(immReset)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenLastCalledWith(["us-east"])
    expect(immReset.disabled).toBe(true)
    await expect.element(page.getByRole("listbox")).toBeVisible()
    await immView.unmount()

    // Staged mode: Reset updates Staged Draft to resetValue without committing until Apply.
    const stagedView = await render(
      <ControlledSelectResetHarness commitMode="staged" />,
    )
    await page.getByTestId("reset-trigger-staged").click()
    await expect.element(page.getByRole("listbox")).toBeVisible()
    const stagedReset = document.querySelector<HTMLButtonElement>(
      '[data-slot="selection-commit-reset"]',
    )!
    expect(stagedReset.disabled).toBe(false)
    await userEvent.click(stagedReset)
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(stagedReset.disabled).toBe(true)
    await userEvent.click(
      document.querySelector<HTMLButtonElement>(
        '[data-slot="selection-commit-apply"]',
      )!,
    )
    expect(onValueChange).toHaveBeenCalledTimes(2)
    expect(onValueChange).toHaveBeenLastCalledWith(["us-east"])
    await stagedView.unmount()
  })

  it("ignores listbox keystrokes from editable descendants, passes render state parity, and supports accent-insensitive typeahead", async () => {
    await page.viewport(390, 844)
    const onValueChange = vi.fn()

    const view = await render(
      <main className="p-4">
        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          defaultValue="us-east"
          onValueChange={onValueChange}
          items={{
            "us-east": "US East",
            eclair: "Éclair",
            disabled: "Disabled Region",
          }}
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger
            data-testid="f05-f06-trigger"
            aria-label="Dessert or region"
          >
            <SysthemeSelectValue placeholder="Choose..." />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <input
              type="text"
              data-testid="embedded-editable-input"
              aria-label="Filter notes"
            />
            <div contentEditable suppressContentEditableWarning>
              <span data-testid="embedded-contenteditable-child">Note</span>
            </div>
            <SysthemeSelectGroup>
              <SysthemeSelectItem
                value="us-east"
                data-testid="item-us-east"
                render={(itemProps, state) => (
                  <div
                    {...itemProps}
                    data-state-selected={String(state.selected)}
                    data-state-highlighted={String(state.highlighted)}
                    data-state-disabled={String(state.disabled)}
                  />
                )}
              >
                US East
              </SysthemeSelectItem>
              <SysthemeSelectItem
                value="eclair"
                data-testid="item-eclair"
                render={(itemProps, state) => (
                  <div
                    {...itemProps}
                    data-state-selected={String(state.selected)}
                    data-state-highlighted={String(state.highlighted)}
                    data-state-disabled={String(state.disabled)}
                  />
                )}
              >
                Éclair
              </SysthemeSelectItem>
              <SysthemeSelectItem
                value="disabled"
                disabled
                data-testid="item-disabled"
                render={(itemProps, state) => (
                  <div
                    {...itemProps}
                    data-state-selected={String(state.selected)}
                    data-state-highlighted={String(state.highlighted)}
                    data-state-disabled={String(state.disabled)}
                  />
                )}
              >
                Disabled Region
              </SysthemeSelectItem>
            </SysthemeSelectGroup>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </main>,
    )

    await page.getByTestId("f05-f06-trigger").click()
    await expect.element(page.getByRole("listbox")).toBeVisible()

    // F-06: function-form render receives { selected, highlighted, disabled } parity.
    const selectedItem = page.getByTestId("item-us-east")
    const eclairItem = page.getByTestId("item-eclair")
    const disabledItem = page.getByTestId("item-disabled")
    await expect
      .element(selectedItem)
      .toHaveAttribute("data-state-selected", "true")
    await expect
      .element(selectedItem)
      .toHaveAttribute("data-state-disabled", "false")
    await expect
      .element(eclairItem)
      .toHaveAttribute("data-state-selected", "false")
    await expect
      .element(disabledItem)
      .toHaveAttribute("data-state-disabled", "true")

    // Focusing an option updates highlighted state passed to render(props, state).
    ;(eclairItem.element() as HTMLElement).focus()
    await nextFrames(2)
    await expect
      .element(eclairItem)
      .toHaveAttribute("data-state-highlighted", "true")
    await expect
      .element(selectedItem)
      .toHaveAttribute("data-state-highlighted", "false")

    // F-15: accent-insensitive typeahead ("e" matches "Éclair" from "US East").
    ;(selectedItem.element() as HTMLElement).focus()
    await nextFrames(1)
    await userEvent.keyboard("e")
    await expect.element(eclairItem).toHaveFocus()

    // F-05: typing & navigation inside an embedded <input> or nested contentEditable
    // is NOT hijacked by AdaptedListbox.
    const embeddedInput = page.getByTestId("embedded-editable-input")
    await userEvent.click(embeddedInput)
    await userEvent.type(embeddedInput, "eu")
    await userEvent.keyboard("{ArrowDown}{Space}{Enter}")
    await expect.element(embeddedInput).toHaveValue("eu ")
    await expect.element(embeddedInput).toHaveFocus()
    expect(onValueChange).not.toHaveBeenCalled()

    const ceChild = page
      .getByTestId("embedded-contenteditable-child")
      .element() as HTMLElement
    const ceEvent = new KeyboardEvent("keydown", {
      key: "ArrowDown",
      bubbles: true,
      cancelable: true,
    })
    ceChild.dispatchEvent(ceEvent)
    expect(ceEvent.defaultPrevented).toBe(false)

    await view.unmount()
  })

  it("preserves custom render aria-disabled on non-disabled AdaptedSelectItem without emitting undefined", async () => {
    await page.viewport(390, 844)

    const view = await render(
      <main className="p-4">
        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          defaultOpen
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger aria-label="Region">
            <SysthemeSelectValue placeholder="Choose region" />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectHeader>
              <SysthemeSelectTitle>Choose region</SysthemeSelectTitle>
            </SysthemeSelectHeader>
            <SysthemeSelectGroup>
              <SysthemeSelectItem
                value="soft-locked"
                render={(props) => (
                  <div
                    aria-disabled="true"
                    data-custom-item="soft"
                    {...props}
                  />
                )}
              >
                Soft Locked
              </SysthemeSelectItem>
              <SysthemeSelectItem value="hard-disabled" disabled>
                Hard Disabled
              </SysthemeSelectItem>
            </SysthemeSelectGroup>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </main>,
    )

    const softOption = page.getByRole("option", { name: "Soft Locked" })
    await expect.element(softOption).toBeVisible()
    expect(softOption.element().getAttribute("aria-disabled")).toBe("true")
    expect(softOption.element().getAttribute("data-custom-item")).toBe("soft")

    const hardOption = page.getByRole("option", { name: "Hard Disabled" })
    expect(hardOption.element().getAttribute("aria-disabled")).toBe("true")

    await view.unmount()
  })

  it("verifies Wave 0E P0s: axe-clean adapted Separator, asymmetric isItemEqualToValue, native aria-label, closed staged typeahead guard, and native staged Footer Shift+Tab", async () => {
    // 1. Drawer: Separator axe clean + asymmetric isItemEqualToValue(itemValue, selectedValue) + Field.Root disabled inheritance
    await page.viewport(390, 844)
    const callOrder: Array<readonly [string, string]> = []
    const itemA = { tag: "item", id: "eu" } as const
    const itemB = { tag: "item", id: "us" } as const
    const selectedA = { tag: "selected", id: "eu" } as const

    const drawerView = await render(
      <main className="p-4">
        <Field.Root name="locked" disabled>
          <SysthemeSelect
            responsive={THREE_WAY_MAP}
            defaultValue="eu-west"
            items={[{ value: "eu-west", label: "EU West" }]}
            sheetSurface={sheetSurface}
          >
            <SysthemeSelectTrigger
              data-testid="field-disabled-select"
              aria-label="Locked"
            >
              <SysthemeSelectValue />
            </SysthemeSelectTrigger>
          </SysthemeSelect>
        </Field.Root>
        <SysthemeSelect<{ readonly tag: string; readonly id: string }>
          responsive={THREE_WAY_MAP}
          defaultOpen
          defaultValue={selectedA}
          itemToStringLabel={(v) => v.id.toUpperCase()}
          itemToStringValue={(v) => v.id}
          isItemEqualToValue={(itemVal, selVal) => {
            callOrder.push([itemVal.tag, selVal.tag])
            return itemVal.id === selVal.id
          }}
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger aria-label="Asymmetric">
            <SysthemeSelectValue />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent>
            <SysthemeSelectHeader>
              <SysthemeSelectTitle>Pick cluster</SysthemeSelectTitle>
            </SysthemeSelectHeader>
            <SysthemeSelectGroup>
              <SysthemeSelectItem value={itemA}>EU</SysthemeSelectItem>
              <SysthemeSelectSeparator data-testid="p0-sep" />
              <SysthemeSelectItem value={itemB}>US</SysthemeSelectItem>
            </SysthemeSelectGroup>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </main>,
    )
    await nextFrames(3)

    await expect
      .element(page.getByTestId("field-disabled-select"))
      .toBeDisabled()
    await expect
      .element(page.getByRole("option", { name: "EU" }))
      .toHaveAttribute("aria-selected", "true")
    expect(callOrder.some(([a, b]) => a === "item" && b === "selected")).toBe(
      true,
    )
    expect(callOrder.some(([a, b]) => a === "selected" && b === "item")).toBe(
      false,
    )
    await expect
      .element(page.getByTestId("p0-sep"))
      .toHaveAttribute("role", "presentation")
    const drawerAxe = await runAxe(document.body)
    expect(drawerAxe.violations).toEqual([])
    await drawerView.unmount()

    // 2. Native Select (staged): aria-label forwarded, closed typeahead blocked, Footer Shift+Tab stays open
    await page.viewport(1280, 800)
    const onValueChange = vi.fn()
    const nativeView = await render(
      <main className="p-4">
        <SysthemeSelect
          responsive={THREE_WAY_MAP}
          commitMode="staged"
          defaultValue="us-east"
          onValueChange={onValueChange}
          items={REGIONS}
          sheetSurface={sheetSurface}
        >
          <SysthemeSelectTrigger
            data-testid="p0-native-trigger"
            aria-label="Native staged"
          >
            <SysthemeSelectValue />
          </SysthemeSelectTrigger>
          <SysthemeSelectContent aria-label="Cluster choices">
            <SysthemeSelectGroup>
              {REGIONS.map((r) => (
                <SysthemeSelectItem key={r.value} value={r.value}>
                  {r.label}
                </SysthemeSelectItem>
              ))}
            </SysthemeSelectGroup>
            <SysthemeSelectFooter>
              <SysthemeSelectCancel data-testid="p0-cancel" />
              <SysthemeSelectApply data-testid="p0-apply" />
            </SysthemeSelectFooter>
          </SysthemeSelectContent>
        </SysthemeSelect>
      </main>,
    )
    await nextFrames(2)

    // Closed typeahead must NOT stage an invisible draft
    const trigger = page.getByTestId("p0-native-trigger")
    ;(trigger.element() as HTMLButtonElement).focus()
    await userEvent.keyboard("e")
    await nextFrames(2)
    expect(onValueChange).not.toHaveBeenCalled()

    // Open -> verify aria-label forwarded and draft still equals committed "us-east"
    await trigger.click()
    await expect.element(page.getByRole("listbox")).toBeVisible()
    expect(
      document
        .querySelector('[data-slot="select-content"]')
        ?.getAttribute("aria-label"),
    ).toBe("Cluster choices")
    await expect
      .element(page.getByRole("option", { name: "US East (N. Virginia)" }))
      .toHaveAttribute("aria-selected", "true")

    // Shift+Tab from Apply -> Cancel -> option keeps popup open!
    const applyBtn = page.getByTestId("p0-apply")
    const cancelBtn = page.getByTestId("p0-cancel")
    ;(applyBtn.element() as HTMLButtonElement).focus()
    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    await expect.element(cancelBtn).toHaveFocus()
    await expect.element(page.getByRole("listbox")).toBeVisible()

    await userEvent.keyboard("{Shift>}{Tab}{/Shift}")
    await nextFrames(2)
    await expect.element(page.getByRole("listbox")).toBeVisible()
    expect(document.activeElement?.getAttribute("role")).toBe("option")

    await nativeView.unmount()
  })
})
