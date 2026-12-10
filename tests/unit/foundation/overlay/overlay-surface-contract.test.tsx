import { describe, expect, it, vi } from "vitest"

import {
  createOverlayChangeEventDetails,
  edgeToDrawerSwipeDirection,
  isVerticalEdge,
  resolveOverlayFinalFocusTarget,
} from "@/lib/overlay-surface-contract"

describe("overlay-surface-contract pure helpers", () => {
  it("creates canonical synthetic change event details with cancel and propagation tracking", () => {
    const customEvent = new Event("pointerdown")
    const trigger = {} as Element
    const details = createOverlayChangeEventDetails({
      reason: "outside-press",
      event: customEvent,
      trigger,
    })

    expect(details.reason).toBe("outside-press")
    expect(details.event).toBe(customEvent)
    expect(details.trigger).toBe(trigger)
    expect(details.isCanceled).toBe(false)
    expect(details.isPropagationAllowed).toBe(false)
    details.cancel()
    details.allowPropagation()
    expect(details.isCanceled).toBe(true)
    expect(details.isPropagationAllowed).toBe(true)

    const defaultDetails = createOverlayChangeEventDetails()
    expect(defaultDetails.reason).toBe("none")
    expect(defaultDetails.event).toBeInstanceOf(Event)
    expect(defaultDetails.trigger).toBeUndefined()
  })

  it("maps EdgeDirection to Drawer swipeDirection and vertical-edge predicates", () => {
    expect(edgeToDrawerSwipeDirection("bottom")).toBe("down")
    expect(edgeToDrawerSwipeDirection("top")).toBe("up")
    expect(edgeToDrawerSwipeDirection("left")).toBe("left")
    expect(edgeToDrawerSwipeDirection("right")).toBe("right")
    expect(edgeToDrawerSwipeDirection(undefined)).toBe("down")

    expect(isVerticalEdge("bottom")).toBe(true)
    expect(isVerticalEdge("top")).toBe(true)
    expect(isVerticalEdge("left")).toBe(false)
    expect(isVerticalEdge("right")).toBe(false)
    expect(isVerticalEdge(undefined)).toBe(false)
  })

  it("resolves finalFocus across booleans, Refs, and callbacks while filtering disconnected elements", () => {
    const connected = {
      isConnected: true,
      focus: vi.fn(),
    } as unknown as HTMLElement
    const disconnected = {
      isConnected: false,
      focus: vi.fn(),
    } as unknown as HTMLElement
    const customTarget = {
      isConnected: true,
      focus: vi.fn(),
    } as unknown as HTMLElement

    expect(resolveOverlayFinalFocusTarget(false, connected, "keyboard")).toBe(
      false,
    )
    expect(resolveOverlayFinalFocusTarget(true, connected, "keyboard")).toBe(
      connected,
    )
    expect(
      resolveOverlayFinalFocusTarget(undefined, disconnected, "keyboard"),
    ).toBe(true)
    expect(
      resolveOverlayFinalFocusTarget(
        { current: customTarget },
        connected,
        "mouse",
      ),
    ).toBe(customTarget)
    expect(
      resolveOverlayFinalFocusTarget(
        { current: disconnected },
        connected,
        "mouse",
      ),
    ).toBe(false)

    const cb = vi.fn((interactionType: string) =>
      interactionType === "keyboard" ? customTarget : null,
    )
    expect(resolveOverlayFinalFocusTarget(cb, connected, "keyboard")).toBe(
      customTarget,
    )
    expect(resolveOverlayFinalFocusTarget(cb, connected, "mouse")).toBe(
      connected,
    )
    expect(
      resolveOverlayFinalFocusTarget(() => false, connected, "keyboard"),
    ).toBe(false)
  })
})
