import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  ResponsiveOverlayProvider,
  useResolvedOverlayTrigger,
  useResponsiveOverlayController,
  type ResponsiveOverlayMeta,
} from "@/components/ui/responsive-overlay"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import { createOverlayChangeEventDetails } from "@/lib/responsive-overlay-helpers"

interface FakeElement {
  readonly id: string
  isConnected: boolean
}

function makeFakeElement(id: string, isConnected = true): FakeElement {
  return { id, isConnected }
}

describe("useResponsiveOverlayController inline trigger payload & post-swap focus (astra:F3)", () => {
  it("tracks inline trigger entries on meta and resolves the active inline opener element after Surface swap instead of the last-mounted sibling trigger", () => {
    let capturedMeta: ResponsiveOverlayMeta<unknown> | null = null
    let capturedOnOpenChange:
      | ((
          open: boolean,
          details: ReturnType<typeof createOverlayChangeEventDetails>,
        ) => void)
      | null = null
    let capturedSetTriggerElement:
      ((element: HTMLElement | null) => void) | null = null

    function Probe() {
      const controller = useResponsiveOverlayController<
        "dialog" | "drawer" | "sheet",
        ReturnType<typeof createOverlayChangeEventDetails>,
        { readonly id: string }
      >({
        responsive: { base: "sheet", md: "dialog" },
        nativeSurface: "dialog",
        defaultModal: true,
      })
      capturedMeta = controller.contextValue.meta
      capturedOnOpenChange = controller.onOpenChange
      capturedSetTriggerElement =
        controller.contextValue.actions.setTriggerElement
      return null
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <Probe />
      </ResponsiveProvider>,
    )

    expect(capturedMeta).not.toBeNull()
    expect(capturedMeta!.registerInlineTriggerEntry).toBeTypeOf("function")

    const triggerA1 = makeFakeElement("trigger-a") as unknown as HTMLElement
    const triggerB1 = makeFakeElement("trigger-b") as unknown as HTMLElement
    const regA = capturedMeta!.registerInlineTriggerEntry!("inline-a", {
      element: triggerA1,
      payload: { id: "A" },
    })
    const regB = capturedMeta!.registerInlineTriggerEntry!("inline-b", {
      element: triggerB1,
      payload: { id: "B" },
    })

    // Both triggers attach to legacy setTriggerElement; B mounts last
    capturedSetTriggerElement!(triggerA1)
    capturedSetTriggerElement!(triggerB1)

    // Open via Trigger A
    capturedOnOpenChange!(
      true,
      createOverlayChangeEventDetails({
        reason: "trigger-press",
        trigger: triggerA1,
      }),
    )
    expect(capturedMeta!.getTriggerElement?.()).toBe(triggerA1)

    // Simulate Surface swap: old A & B detach; new A & B mount in order A then B
    ;(triggerA1 as unknown as FakeElement).isConnected = false
    ;(triggerB1 as unknown as FakeElement).isConnected = false
    regA.update({ element: null, payload: { id: "A" } })
    regB.update({ element: null, payload: { id: "B" } })

    const triggerA2 = makeFakeElement("trigger-a") as unknown as HTMLElement
    const triggerB2 = makeFakeElement("trigger-b") as unknown as HTMLElement
    regA.update({ element: triggerA2, payload: { id: "A" } })
    capturedSetTriggerElement!(triggerA2)
    regB.update({ element: triggerB2, payload: { id: "B" } })
    capturedSetTriggerElement!(triggerB2)

    // Must restore focus to rebound Trigger A, NOT last-mounted Trigger B
    expect(capturedMeta!.getTriggerElement?.()).toBe(triggerA2)

    regA.unregister()
    regB.unregister()
  })

  it("defers controlled inline open metadata via double-rAF when open={false} ignores the request and commits payload on accepted open", () => {
    const queuedFrames = new Map<number, FrameRequestCallback>()
    let nextFrameId = 1
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((cb: FrameRequestCallback) => {
        const id = nextFrameId++
        queuedFrames.set(id, cb)
        return id
      }),
    )
    vi.stubGlobal(
      "cancelAnimationFrame",
      vi.fn((id: number) => {
        queuedFrames.delete(id)
      }),
    )

    try {
      let capturedMeta: ResponsiveOverlayMeta<unknown> | null = null
      let capturedOnOpenChange:
        | ((
            open: boolean,
            details: ReturnType<typeof createOverlayChangeEventDetails>,
          ) => void)
        | null = null
      const onOpenChange = vi.fn()

      function ControlledClosedProbe() {
        const controller = useResponsiveOverlayController<
          "dialog" | "drawer" | "sheet",
          ReturnType<typeof createOverlayChangeEventDetails>,
          { readonly id: string }
        >({
          responsive: { base: "sheet", md: "dialog" },
          nativeSurface: "dialog",
          open: false,
          onOpenChange,
          defaultModal: true,
        })
        capturedMeta = controller.contextValue.meta
        capturedOnOpenChange = controller.onOpenChange
        return null
      }

      renderToString(
        <ResponsiveProvider ssrBreakpoint="md">
          <ControlledClosedProbe />
        </ResponsiveProvider>,
      )

      const triggerA = makeFakeElement("ctrl-a") as unknown as HTMLElement
      const regA = capturedMeta!.registerInlineTriggerEntry!("ctrl-a", {
        element: triggerA,
        payload: { id: "A" },
      })

      // Request open while controlled open={false} -> must NOT commit active trigger immediately
      capturedOnOpenChange!(
        true,
        createOverlayChangeEventDetails({
          reason: "trigger-press",
          trigger: triggerA,
        }),
      )
      expect(onOpenChange).toHaveBeenCalledTimes(1)
      expect(capturedMeta!.getTriggerElement?.()).toBeNull()
      expect(queuedFrames.size).toBe(1)

      // Drain double-rAF without accepting open -> pending record clears cleanly
      const [f1Id, f1] = [...queuedFrames.entries()][0]!
      queuedFrames.delete(f1Id)
      f1(16)
      const [f2Id, f2] = [...queuedFrames.entries()][0]!
      queuedFrames.delete(f2Id)
      f2(32)
      expect(queuedFrames.size).toBe(0)
      expect(capturedMeta!.getTriggerElement?.()).toBeNull()

      regA.unregister()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it("updates inline trigger element registration via useResolvedOverlayTrigger ref callback", () => {
    let capturedMeta: ResponsiveOverlayMeta<unknown> | null = null
    let capturedTriggerRef:
      ((node: HTMLButtonElement | null) => () => void) | null = null

    function InlineTrigger() {
      const { triggerRef } = useResolvedOverlayTrigger<
        "dialog" | "drawer" | "sheet",
        { readonly row: string }
      >({
        handle: undefined,
        id: "row-1",
        payload: { row: "alpha" },
        ref: undefined,
        isSurface: (v): v is "dialog" | "drawer" | "sheet" =>
          v === "dialog" || v === "drawer" || v === "sheet",
        fallbackSurface: "dialog",
        missingRootMessage: "missing",
      })
      capturedTriggerRef = triggerRef
      return null
    }

    function Root() {
      const controller = useResponsiveOverlayController<
        "dialog" | "drawer" | "sheet",
        ReturnType<typeof createOverlayChangeEventDetails>,
        { readonly row: string }
      >({
        responsive: { base: "sheet", md: "dialog" },
        nativeSurface: "dialog",
        defaultModal: true,
      })
      capturedMeta = controller.contextValue.meta
      return (
        <ResponsiveOverlayProvider value={controller.contextValue}>
          <InlineTrigger />
        </ResponsiveOverlayProvider>
      )
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="md">
        <Root />
      </ResponsiveProvider>,
    )

    expect(capturedMeta!.registerInlineTriggerEntry).toBeTypeOf("function")
    expect(capturedTriggerRef).toBeTypeOf("function")
  })
})
