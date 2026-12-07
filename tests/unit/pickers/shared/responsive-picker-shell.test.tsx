import { createRef } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { Button } from "@/components/ui/button"
import {
  PickerFooter,
  PickerPreset,
  PickerPresets,
  PickerValue,
} from "@/components/ui/picker-shell"
import {
  ResponsivePickerShell,
  ResponsivePickerShellClose,
  ResponsivePickerShellContent,
  ResponsivePickerShellDescription,
  ResponsivePickerShellHeader,
  ResponsivePickerShellTitle,
  ResponsivePickerShellTrigger,
  areOverlayOptionsEqual,
  createTimeViewInitialFocusTarget,
  useResponsivePickerShell,
  useStabilizedOverlayOptions,
  useStabilizedResponsiveInput,
  type ResponsivePickerShellContextValue,
} from "@/components/ui/responsive-picker-shell"
import type { ResponsivePopoverActions } from "@/components/ui/responsive-popover"

describe("ResponsivePickerShell", () => {
  it("composes PickerShell inside ResponsivePopover + ResponsivePickerFrame + useTouchSafeInitialFocus across Surfaces with zero auto-mounted form proxies", () => {
    let nativeCtx: ResponsivePickerShellContextValue | null = null
    let drawerCtx: ResponsivePickerShellContextValue | null = null
    let sheetCtx: ResponsivePickerShellContextValue | null = null
    const actionsRef = createRef<ResponsivePopoverActions | null>()
    const finalFocusRef = createRef<HTMLButtonElement | null>()

    function Probe({
      onCapture,
    }: {
      readonly onCapture: (ctx: ResponsivePickerShellContextValue) => void
    }) {
      onCapture(useResponsivePickerShell())
      return null
    }

    const nativeHtml = renderToString(
      <ResponsivePickerShell<string | null>
        responsive={{ base: "popover" }}
        emptyValue={null}
        defaultValue="09:00"
        triggerId="start-trigger"
        actionsRef={actionsRef}
      >
        <Probe
          onCapture={(ctx) => {
            nativeCtx = ctx
          }}
        />
        <ResponsivePickerShellTrigger
          id="start-trigger"
          render={<Button variant="outline" />}
        >
          <PickerValue<string | null> placeholder="Select time" />
        </ResponsivePickerShellTrigger>
        <ResponsivePickerShellContent finalFocus={finalFocusRef}>
          <ResponsivePickerShellHeader>
            <ResponsivePickerShellTitle>Pick time</ResponsivePickerShellTitle>
            <ResponsivePickerShellDescription>
              Choose a slot
            </ResponsivePickerShellDescription>
            <ResponsivePickerShellClose>Close</ResponsivePickerShellClose>
          </ResponsivePickerShellHeader>
          <PickerPresets aria-label="Time presets">
            <PickerPreset<string | null> value="09:00">9:00 AM</PickerPreset>
          </PickerPresets>
          <PickerFooter />
        </ResponsivePickerShellContent>
      </ResponsivePickerShell>,
    )

    expect(nativeCtx).not.toBeNull()
    expect(nativeCtx!.surface).toBe("popover")
    expect(typeof nativeCtx!.initialFocus).toBe("function")
    expect(nativeCtx!.popupRef).toBeDefined()
    expect(nativeHtml).toContain("09:00")
    expect(nativeHtml).toContain('id="start-trigger"')
    expect(nativeHtml).not.toContain('data-slot="picker-form-field"')

    const drawerHtml = renderToString(
      <ResponsivePickerShell<string | null>
        responsive={{ base: { surface: "drawer", edge: "bottom" } }}
        emptyValue={null}
        defaultValue="14:00"
        commitMode="staged"
      >
        <Probe
          onCapture={(ctx) => {
            drawerCtx = ctx
          }}
        />
        <ResponsivePickerShellTrigger render={<Button variant="outline" />}>
          <PickerValue<string | null> placeholder="Select time" />
        </ResponsivePickerShellTrigger>
        <ResponsivePickerShellContent>
          <PickerPresets aria-label="Time presets">
            <PickerPreset<string | null> value="14:00">2:00 PM</PickerPreset>
          </PickerPresets>
          <PickerFooter />
        </ResponsivePickerShellContent>
      </ResponsivePickerShell>,
    )

    expect(drawerCtx).not.toBeNull()
    expect(drawerCtx!.surface).toBe("drawer")
    expect(drawerCtx!.edge).toBe("bottom")
    expect(drawerHtml).toContain("14:00")

    renderToString(
      <ResponsivePickerShell<string | null>
        responsive={{ base: { surface: "sheet", edge: "right" } }}
        emptyValue={null}
        defaultValue="18:00"
      >
        <Probe
          onCapture={(ctx) => {
            sheetCtx = ctx
          }}
        />
        <ResponsivePickerShellTrigger render={<Button variant="outline" />}>
          <PickerValue<string | null> placeholder="Select time" />
        </ResponsivePickerShellTrigger>
      </ResponsivePickerShell>,
    )

    expect(sheetCtx).not.toBeNull()
    expect(sheetCtx!.surface).toBe("sheet")
    expect(sheetCtx!.edge).toBe("right")
  })

  it("stabilizes responsive inputs via ResponsiveEngine helpers without JSON.stringify/JSON.parse", () => {
    const stringifySpy = vi.spyOn(JSON, "stringify")
    const parseSpy = vi.spyOn(JSON, "parse")
    let captured: unknown = null

    function StabilizeProbe() {
      captured = useStabilizedResponsiveInput({
        base: { surface: "drawer" },
        lg: "popover",
      })
      return null
    }

    renderToString(<StabilizeProbe />)
    expect(captured).toEqual({ base: "drawer", lg: "popover" })
    expect(Object.isFrozen(captured)).toBe(true)
    expect(stringifySpy).not.toHaveBeenCalled()
    expect(parseSpy).not.toHaveBeenCalled()
    stringifySpy.mockRestore()
    parseSpy.mockRestore()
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
