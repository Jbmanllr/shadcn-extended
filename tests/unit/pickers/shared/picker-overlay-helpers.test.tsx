import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  areOverlayOptionsEqual,
  createTimeViewInitialFocusTarget,
  useStabilizedOverlayOptions,
  useStabilizedResponsiveInput,
} from "@/lib/picker-overlay-helpers"

describe("picker-overlay-helpers", () => {
  it("stabilizes responsive inputs via ResponsiveEngine helpers without JSON.stringify/JSON.parse", () => {
    const stringifySpy = vi.spyOn(JSON, "stringify")
    const parseSpy = vi.spyOn(JSON, "parse")
    let captured: unknown = null

    function StabilizeProbe() {
      captured = useStabilizedResponsiveInput({
        base: "drawer",
        lg: "popover",
      })
      return null
    }

    try {
      renderToString(<StabilizeProbe />)
      expect(captured).toEqual({ base: "drawer", lg: "popover" })
      expect(Object.isFrozen(captured)).toBe(true)
      expect(stringifySpy).not.toHaveBeenCalled()
      expect(parseSpy).not.toHaveBeenCalled()
    } finally {
      stringifySpy.mockRestore()
      parseSpy.mockRestore()
    }
  })

  it("builds slot-scoped selectors in createTimeViewInitialFocusTarget with optional tab bounding", () => {
    const target = { id: "slot-0" } as unknown as HTMLElement
    const selectors: string[] = []
    const popup = {
      querySelector: vi.fn((sel: string) => {
        selectors.push(sel)
        return target
      }),
    } as unknown as HTMLDivElement

    const finder = createTimeViewInitialFocusTarget("custom-time")
    expect(finder(null)).toBeNull()
    expect(finder(popup)).toBe(target)
    expect(selectors[0]).toContain('[data-slot="custom-time-input"]')
    expect(selectors[0]).toContain('[data-slot="custom-time-slot"]')

    const tabTarget = { id: "tab-opt" } as unknown as HTMLElement
    const resolveInTabs = vi.fn(() => tabTarget)
    const tabbedFinder = createTimeViewInitialFocusTarget("custom-range", {
      includeInput: false,
      resolveInTabs,
    })
    expect(tabbedFinder(popup)).toBe(tabTarget)
    expect(resolveInTabs).toHaveBeenCalledWith(
      popup,
      expect.not.stringContaining("custom-range-input"),
    )
  })

  it("structurally stabilizes drawerProps and sheetProps without JSON serialization and detects key/array mutations", () => {
    expect(areOverlayOptionsEqual(undefined, undefined)).toBe(true)
    expect(areOverlayOptionsEqual(undefined, { showSwipeHandle: true })).toBe(
      false,
    )
    expect(
      areOverlayOptionsEqual(
        { showSwipeHandle: true, snapPoints: [0.5, 1] },
        { showSwipeHandle: true, snapPoints: [0.5, 1] },
      ),
    ).toBe(true)
    expect(
      areOverlayOptionsEqual(
        { showSwipeHandle: true, snapPoints: [0.5, 1] },
        { showSwipeHandle: true, snapPoints: [0.5, 0.9] },
      ),
    ).toBe(false)
    // Key-list length/order changes are never skipped
    expect(
      areOverlayOptionsEqual(
        { showSwipeHandle: true, disablePointerDismissal: false },
        { disablePointerDismissal: false, showSwipeHandle: true },
      ),
    ).toBe(false)
    expect(
      areOverlayOptionsEqual(
        { showSwipeHandle: true },
        { showSwipeHandle: true, disablePointerDismissal: undefined },
      ),
    ).toBe(false)

    let capturedDrawer: unknown = null
    let capturedSheet: unknown = null
    function OverlayOptionsProbe() {
      capturedDrawer = useStabilizedOverlayOptions({
        showSwipeHandle: true,
        snapPoints: [0.5, 1],
      })
      capturedSheet = useStabilizedOverlayOptions({
        disablePointerDismissal: true,
      })
      return null
    }
    renderToString(<OverlayOptionsProbe />)
    expect(capturedDrawer).toEqual({
      showSwipeHandle: true,
      snapPoints: [0.5, 1],
    })
    expect(Object.isFrozen(capturedDrawer)).toBe(true)
    expect(
      Object.isFrozen(
        (capturedDrawer as { readonly snapPoints?: readonly unknown[] })
          .snapPoints,
      ),
    ).toBe(true)
    expect(capturedSheet).toEqual({ disablePointerDismissal: true })
    expect(Object.isFrozen(capturedSheet)).toBe(true)
  })
})
