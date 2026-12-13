import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  PICKER_ACTIVE_TABPANEL_SELECTOR,
  PickerTabs,
  PickerTabsList,
  PickerTabsPanel,
  PickerTabsTrigger,
  findPickerTabsInitialFocusTarget,
  queryActivePickerTabPanel,
} from "@/components/ui/shadcn-extended/picker-tabs"

describe("PickerTabs", () => {
  it("isolates host stock Tabs, applies min-h-11 on Drawer and Sheet, and defaults PickerTabsPanel to keepMounted", () => {
    const drawerHtml = renderToString(
      <PickerTabs defaultValue="start" surface="drawer">
        <PickerTabsList>
          <PickerTabsTrigger value="start">Start</PickerTabsTrigger>
          <PickerTabsTrigger value="end">End</PickerTabsTrigger>
        </PickerTabsList>
        <PickerTabsPanel value="start">Start panel body</PickerTabsPanel>
        <PickerTabsPanel value="end">End panel body</PickerTabsPanel>
      </PickerTabs>,
    )

    expect(drawerHtml).toContain('data-slot="tabs"')
    expect(drawerHtml).toContain('data-slot="tabs-list"')
    expect(drawerHtml).toContain('data-surface="drawer"')
    expect(drawerHtml).toContain("min-h-11")
    expect(drawerHtml).not.toContain("data-[surface=drawer]:min-h-11")
    expect(drawerHtml).not.toContain("data-[surface=sheet]:min-h-11")
    // Both panels stay mounted in SSR/DOM because keepMounted defaults to true
    expect(drawerHtml).toContain("Start panel body")
    expect(drawerHtml).toContain("End panel body")

    // Consumer className overrides min-h-11 cleanly via tailwind-merge (S5)
    const overriddenDrawerHtml = renderToString(
      <PickerTabs defaultValue="start" surface="drawer">
        <PickerTabsList className="min-h-8">
          <PickerTabsTrigger value="start" className="min-h-8">
            Start
          </PickerTabsTrigger>
        </PickerTabsList>
        <PickerTabsPanel value="start">Start panel body</PickerTabsPanel>
      </PickerTabs>,
    )
    expect(overriddenDrawerHtml).toContain("min-h-8")
    expect(overriddenDrawerHtml).not.toMatch(/(?<![:\w-])min-h-11(?![:\w-])/)

    const sheetHtml = renderToString(
      <PickerTabs defaultValue="start" surface="sheet">
        <PickerTabsList>
          <PickerTabsTrigger value="start">Start</PickerTabsTrigger>
        </PickerTabsList>
        <PickerTabsPanel value="start">Sheet panel</PickerTabsPanel>
      </PickerTabs>,
    )
    expect(sheetHtml).toContain('data-surface="sheet"')
    expect(sheetHtml).toContain("min-h-11")
    expect(sheetHtml).toContain("min-h-0")
    expect(drawerHtml).toContain("min-h-0")
    expect(drawerHtml).toContain("group-data-horizontal/tabs:h-auto")
    expect(drawerHtml).not.toContain("group-data-horizontal/tabs:h-8")
    expect(drawerHtml).not.toContain("h-[calc(100%-1px)]")
    expect(drawerHtml).toContain("self-stretch")
    expect(sheetHtml).toContain("group-data-horizontal/tabs:h-auto")
    expect(sheetHtml).not.toContain("group-data-horizontal/tabs:h-8")
    expect(sheetHtml).not.toContain("h-[calc(100%-1px)]")

    const nativeHtml = renderToString(
      <PickerTabs defaultValue="start" surface="native">
        <PickerTabsList>
          <PickerTabsTrigger value="start">Start</PickerTabsTrigger>
        </PickerTabsList>
        <PickerTabsPanel value="start">Native panel</PickerTabsPanel>
      </PickerTabs>,
    )
    expect(nativeHtml).toContain("group-data-horizontal/tabs:h-8")
    expect(nativeHtml).toContain("h-[calc(100%-1px)]")
    expect(nativeHtml).toContain("any-pointer-coarse:h-auto")
    expect(nativeHtml).toContain(
      "any-pointer-coarse:group-data-horizontal/tabs:h-auto",
    )
    expect(nativeHtml).toContain("any-pointer-coarse:self-stretch")
  })

  it("excludes tabindex=-1, hidden inputs, hidden, inert, disabled, and aria-disabled controls in DEFAULT_FOCUSABLE_IN_PANEL_SELECTOR", () => {
    const capturedSelectors: string[] = []
    const fallbackPanel = {
      querySelector: vi.fn((selector: string) => {
        capturedSelectors.push(selector)
        return null
      }),
    } as unknown as HTMLElement
    const container = {
      querySelector: vi.fn((selector: string) =>
        selector.includes('[role="tabpanel"]') ? fallbackPanel : null,
      ),
    } as unknown as HTMLElement

    expect(findPickerTabsInitialFocusTarget(container)).toBe(fallbackPanel)
    expect(capturedSelectors).toHaveLength(1)

    const branches = capturedSelectors[0]!
      .split(",")
      .map((branch) => branch.trim())
    expect(branches.length).toBeGreaterThanOrEqual(6)

    for (const branch of branches) {
      expect(branch).toContain(":not([disabled])")
      expect(branch).toContain(':not([aria-disabled="true"])')
      expect(branch).toContain(":not([hidden])")
      expect(branch).toContain(":not([inert])")
      if (!branch.startsWith('[tabindex="0"]')) {
        expect(branch).toContain(':not([tabindex="-1"])')
      }
      if (branch.startsWith("input")) {
        expect(branch).toContain(':not([type="hidden"])')
      }
    }
  })

  it("bounds initialFocus strictly to [role=tabpanel]:not([hidden])", () => {
    expect(PICKER_ACTIVE_TABPANEL_SELECTOR).toBe(
      '[role="tabpanel"]:not([hidden])',
    )

    const activeOption = { id: "active-option" } as unknown as HTMLElement
    const activePanel = {
      querySelector: vi.fn((selector: string) =>
        selector.includes('tabindex="0"') ? activeOption : null,
      ),
    } as unknown as HTMLElement

    const container = {
      querySelector: vi.fn((selector: string) =>
        selector === '[role="tabpanel"]:not([hidden])' ? activePanel : null,
      ),
    } as unknown as HTMLElement

    expect(queryActivePickerTabPanel(container)).toBe(activePanel)
    expect(findPickerTabsInitialFocusTarget(container)).toBe(activeOption)
    expect(container.querySelector).toHaveBeenCalledWith(
      '[role="tabpanel"]:not([hidden])',
    )

    // Custom inner selector searches inside activePanel only
    const customTarget = { id: "custom-btn" } as unknown as HTMLElement
    const customPanel = {
      querySelector: vi.fn((sel: string) =>
        sel === '[data-slot="time-picker-option"][tabindex="0"]'
          ? customTarget
          : null,
      ),
    } as unknown as HTMLElement
    const customContainer = {
      querySelector: vi.fn((sel: string) =>
        sel === '[role="tabpanel"]:not([hidden])' ? customPanel : null,
      ),
    } as unknown as HTMLElement

    expect(
      findPickerTabsInitialFocusTarget(
        customContainer,
        '[data-slot="time-picker-option"][tabindex="0"]',
      ),
    ).toBe(customTarget)

    // Returns null when no visible tabpanel exists
    const emptyContainer = {
      querySelector: vi.fn(() => null),
    } as unknown as HTMLElement
    expect(findPickerTabsInitialFocusTarget(emptyContainer)).toBeNull()
  })
})
