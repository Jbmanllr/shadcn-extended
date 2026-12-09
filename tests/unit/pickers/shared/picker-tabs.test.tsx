import { act, createElement } from "react"
import { createRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  PICKER_ACTIVE_TABPANEL_SELECTOR,
  PickerTabs,
  PickerTabsList,
  PickerTabsPanel,
  PickerTabsTrigger,
  findPickerTabsInitialFocusTarget,
  queryActivePickerTabPanel,
  useTabAutoAdvanceFocus,
} from "@/components/ui/picker-tabs"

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

describe("useTabAutoAdvanceFocus controlled startTransition & expiry (F18)", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = undefined
  })

  function installFakeRafDomEnv() {
    ;(
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true

    class FakeNode {}
    let nextRafId = 1
    const rafQueue = new Map<number, FrameRequestCallback>()
    const cancelledIds: number[] = []

    const fakeDoc = {
      nodeType: 9,
      activeElement: null as unknown,
      addEventListener() {},
      removeEventListener() {},
      createElement: () => ({
        nodeType: 1,
        addEventListener() {},
        removeEventListener() {},
      }),
    }
    const fakeWin = {
      document: fakeDoc,
      HTMLIFrameElement: class {},
      addEventListener() {},
      removeEventListener() {},
      requestAnimationFrame(cb: FrameRequestCallback): number {
        const id = nextRafId++
        rafQueue.set(id, cb)
        return id
      },
      cancelAnimationFrame(id: number): void {
        cancelledIds.push(id)
        rafQueue.delete(id)
      },
    }
    ;(fakeDoc as { defaultView?: unknown }).defaultView = fakeWin
    vi.stubGlobal("Node", FakeNode)
    vi.stubGlobal("window", fakeWin)
    vi.stubGlobal("document", fakeDoc)
    vi.stubGlobal("requestAnimationFrame", fakeWin.requestAnimationFrame)
    vi.stubGlobal("cancelAnimationFrame", fakeWin.cancelAnimationFrame)

    const rootContainer = {
      nodeType: 1,
      tagName: "DIV",
      namespaceURI: "http://www.w3.org/1999/xhtml",
      ownerDocument: fakeDoc,
      firstChild: null,
      childNodes: [],
      addEventListener() {},
      removeEventListener() {},
      appendChild() {},
      removeChild() {},
    } as unknown as HTMLElement

    return {
      FakeNode,
      fakeDoc,
      rootContainer,
      cancelledIds,
      pendingRafCount: () => rafQueue.size,
      flushRaf() {
        const batch = [...rafQueue.entries()]
        rafQueue.clear()
        for (const [, cb] of batch) {
          cb(0)
        }
      },
    }
  }

  it("retains pending arrival focus across microtasks and frame 1 for startTransition controlled tab switches, expires declined switches after 2 frames, and cancels queued rAF on unmount", async () => {
    const env = installFakeRafDomEnv()

    const activeDayButton = new env.FakeNode()
    env.fakeDoc.activeElement = activeDayButton
    const departingPanel = {
      contains: (node: unknown) => node === activeDayButton,
    } as unknown as HTMLElement
    const evacuationTarget = { focus: vi.fn() } as unknown as HTMLElement
    const arrivalTarget = { focus: vi.fn() } as unknown as HTMLElement
    const onSwitchTab = vi.fn()

    let handle: ReturnType<
      typeof useTabAutoAdvanceFocus<"date" | "time">
    > | null = null

    function Probe({ activeTab }: { readonly activeTab: "date" | "time" }) {
      handle = useTabAutoAdvanceFocus<"date" | "time">({
        activeTab,
        inputCapability: "fine",
        getDepartingPanel: () => departingPanel,
        getEvacuationTarget: () => evacuationTarget,
        getArrivalTarget: () => arrivalTarget,
        onSwitchTab,
      })
      return null
    }

    const root = createRoot(env.rootContainer)
    try {
      await act(async () => {
        root.render(createElement(Probe, { activeTab: "date" }))
      })

      // 1. Controlled startTransition acceptance: survives microtask drain AND frame 1 before committing activeTab="time"
      await act(async () => {
        handle!.scheduleAdvance("time")
      })
      expect(evacuationTarget.focus).toHaveBeenCalledTimes(1)
      expect(onSwitchTab).toHaveBeenCalledWith("time")

      // Drain microtasks and tick frame 1 (simulating a deferred startTransition render)
      await Promise.resolve()
      await Promise.resolve()
      env.flushRaf()

      await act(async () => {
        root.render(createElement(Probe, { activeTab: "time" }))
      })
      expect(arrivalTarget.focus).toHaveBeenCalledTimes(1)
      expect(arrivalTarget.focus).toHaveBeenCalledWith({ preventScroll: true })
      expect(env.pendingRafCount()).toBe(0)

      // 2. Controlled declined switch: expires after 2 frames so a later external tab change does NOT replay stale focus
      await act(async () => {
        root.render(createElement(Probe, { activeTab: "date" }))
      })
      await act(async () => {
        handle!.scheduleAdvance("time")
      })
      expect(env.pendingRafCount()).toBe(1)
      env.flushRaf()
      expect(env.pendingRafCount()).toBe(1)
      env.flushRaf()
      expect(env.pendingRafCount()).toBe(0)

      await act(async () => {
        root.render(createElement(Probe, { activeTab: "time" }))
      })
      // Still only 1 arrival focus from scenario 1
      expect(arrivalTarget.focus).toHaveBeenCalledTimes(1)

      // 3. Unmounting while pending cancels any queued animation frame
      await act(async () => {
        root.render(createElement(Probe, { activeTab: "date" }))
      })
      await act(async () => {
        handle!.scheduleAdvance("time")
      })
      expect(env.pendingRafCount()).toBe(1)
    } finally {
      await act(async () => {
        root.unmount()
      })
    }
    expect(env.pendingRafCount()).toBe(0)
    expect(env.cancelledIds.length).toBeGreaterThanOrEqual(2)
  })
})
