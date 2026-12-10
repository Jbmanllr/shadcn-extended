import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  DrawerSurfaceHeader,
  DrawerSurfaceRoot,
  DrawerSurfaceTitle,
} from "@/components/ui/drawer-surface"
import {
  SheetSurfaceHeader,
  SheetSurfaceRoot,
  SheetSurfaceTitle,
} from "@/components/ui/sheet-surface"
import {
  createOverlayChangeEventDetails,
  edgeToDrawerSwipeDirection,
  EMPTY_SNAP_POINTS,
  EMPTY_SURFACE_SNAPSHOT,
  getEmptySurfaceSnapshot,
  getOverlayPrimitiveHandle,
  hasAccessibleDialogName,
  isVerticalEdge,
  resolveOverlayChildren,
  resolveOverlayDrawerSnapPoints,
  resolveOverlayFinalFocusTarget,
  resolveOverlayShowCloseButton,
  type AdaptiveOverlaySurfaceHandleLike,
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

  it("resolves showCloseButton defaults and payload render children cleanly", () => {
    expect(resolveOverlayShowCloseButton(undefined, "drawer")).toBe(false)
    expect(resolveOverlayShowCloseButton(undefined, "sheet")).toBe(true)
    expect(resolveOverlayShowCloseButton(true, "drawer")).toBe(true)
    expect(resolveOverlayShowCloseButton(false, "sheet")).toBe(false)
    expect(
      resolveOverlayShowCloseButton<"drawer" | "sheet">(
        { drawer: true, sheet: false },
        "drawer",
      ),
    ).toBe(true)
    expect(
      resolveOverlayShowCloseButton<"drawer" | "sheet">(
        { drawer: true, sheet: false },
        "sheet",
      ),
    ).toBe(false)

    expect(resolveOverlayChildren("static", { id: 1 })).toBe("static")
    expect(
      resolveOverlayChildren(
        ({ payload }) => `payload:${payload?.id ?? "none"}`,
        { id: 42 },
      ),
    ).toBe("payload:42")
  })

  it("validates accessible dialog names across aria-label, connected IDREFs, and ShadowRoot targets", () => {
    const makeEl = (
      attrs: Record<string, string | null>,
      options?: {
        readonly isConnected?: boolean
        readonly byId?: Record<
          string,
          {
            readonly textContent?: string | null
            readonly ariaLabel?: string | null
            readonly alt?: string | null
            readonly descendants?: readonly {
              readonly ariaLabel?: string | null
              readonly alt?: string | null
            }[]
          }
        >
      },
    ): Element => {
      const root = {
        getElementById(id: string) {
          const hit = options?.byId?.[id]
          if (!hit) return null
          return {
            textContent: hit.textContent ?? "",
            getAttribute(name: string) {
              if (name === "aria-label") return hit.ariaLabel ?? null
              if (name === "alt") return hit.alt ?? null
              return null
            },
            querySelectorAll() {
              return (hit.descendants ?? []).map((d) => ({
                getAttribute(name: string) {
                  if (name === "aria-label") return d.ariaLabel ?? null
                  if (name === "alt") return d.alt ?? null
                  return null
                },
              }))
            },
          }
        },
      }
      return {
        isConnected: options?.isConnected ?? false,
        getAttribute(name: string) {
          return attrs[name] ?? null
        },
        getRootNode() {
          return root
        },
      } as unknown as Element
    }

    expect(hasAccessibleDialogName(makeEl({ "aria-label": "Filters" }))).toBe(
      true,
    )
    expect(hasAccessibleDialogName(makeEl({ "aria-label": "   " }))).toBe(false)
    expect(hasAccessibleDialogName(makeEl({}))).toBe(false)
    expect(
      hasAccessibleDialogName(
        makeEl(
          { "aria-labelledby": "title-1" },
          { isConnected: true, byId: { "title-1": { textContent: "Edit" } } },
        ),
      ),
    ).toBe(true)
    expect(
      hasAccessibleDialogName(
        makeEl(
          { "aria-labelledby": "missing-id" },
          { isConnected: true, byId: {} },
        ),
      ),
    ).toBe(false)
    expect(
      hasAccessibleDialogName(
        makeEl(
          { "aria-labelledby": "img-title" },
          {
            isConnected: true,
            byId: {
              "img-title": {
                textContent: "",
                descendants: [{ alt: "Profile avatar" }],
              },
            },
          },
        ),
      ),
    ).toBe(true)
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

  it("exposes canonical empty snapshots, primitive-handle cache lookup, and Drawer snapPoints resolution", () => {
    expect(EMPTY_SURFACE_SNAPSHOT).toEqual({
      activeSurface: null,
      activeEdge: null,
    })
    expect(getEmptySurfaceSnapshot()).toBe(EMPTY_SURFACE_SNAPSHOT)
    expect(EMPTY_SNAP_POINTS).toEqual({
      snapPoints: undefined,
      snapPoint: undefined,
      defaultSnapPoint: undefined,
      onSnapPointChange: undefined,
      snapToSequentialPoints: undefined,
    })

    const cache = new Map<string, unknown>()
    const handleLike: Pick<
      AdaptiveOverlaySurfaceHandleLike,
      "getPrimitiveHandle"
    > = {
      getPrimitiveHandle(key, factory) {
        if (!cache.has(key)) {
          cache.set(key, factory())
        }
        return cache.get(key) as ReturnType<typeof factory>
      },
    }
    const factory = vi.fn(() => ({ id: "dialog-handle" }))
    expect(
      getOverlayPrimitiveHandle(undefined, "dialog", factory),
    ).toBeUndefined()
    expect(
      getOverlayPrimitiveHandle(handleLike, "dialog", factory, false),
    ).toBeUndefined()
    expect(factory).not.toHaveBeenCalled()

    const first = getOverlayPrimitiveHandle(handleLike, "dialog", factory)
    const second = getOverlayPrimitiveHandle(
      handleLike,
      "dialog",
      factory,
      true,
    )
    expect(first).toEqual({ id: "dialog-handle" })
    expect(second).toBe(first)
    expect(factory).toHaveBeenCalledTimes(1)

    const onSnapPointChange = vi.fn()
    const drawerOpts = {
      snapPoints: [0.4, 0.9] as (number | string)[],
      defaultSnapPoint: 0.4,
      onSnapPointChange,
      snapToSequentialPoints: true,
    }
    expect(
      resolveOverlayDrawerSnapPoints(true, "drawer", "bottom", undefined),
    ).toBe(EMPTY_SNAP_POINTS)
    expect(
      resolveOverlayDrawerSnapPoints(true, "drawer", "bottom", {
        snapPoints: [],
      }),
    ).toBe(EMPTY_SNAP_POINTS)
    expect(
      resolveOverlayDrawerSnapPoints(true, "drawer", "bottom", drawerOpts),
    ).toEqual({
      snapPoints: [0.4, 0.9],
      snapPoint: undefined,
      defaultSnapPoint: 0.4,
      onSnapPointChange,
      snapToSequentialPoints: true,
    })
    // Horizontal drawer when another breakpoint has a vertical drawer preserves defaultSnapPoint fallback
    expect(
      resolveOverlayDrawerSnapPoints(true, "drawer", "right", drawerOpts),
    ).toEqual({
      ...EMPTY_SNAP_POINTS,
      defaultSnapPoint: 0.4,
    })
    expect(
      resolveOverlayDrawerSnapPoints(true, "drawer", "right", {
        snapPoints: [0.5, 1],
      }),
    ).toEqual({
      ...EMPTY_SNAP_POINTS,
      defaultSnapPoint: 0.5,
    })
    // Controlled snapPoint or no vertical drawer or non-drawer surface yields EMPTY_SNAP_POINTS
    expect(
      resolveOverlayDrawerSnapPoints(true, "drawer", "right", {
        ...drawerOpts,
        snapPoint: 0.9,
      }),
    ).toBe(EMPTY_SNAP_POINTS)
    expect(
      resolveOverlayDrawerSnapPoints(false, "drawer", "right", drawerOpts),
    ).toBe(EMPTY_SNAP_POINTS)
    expect(
      resolveOverlayDrawerSnapPoints(true, "dialog", undefined, drawerOpts),
    ).toBe(EMPTY_SNAP_POINTS)
  })
})

describe("split Surface header close clearance hardening", () => {
  it("applies edge-specific close clearance on DrawerSurfaceHeader and SheetSurfaceHeader", () => {
    for (const edge of ["bottom", "top", "left", "right"] as const) {
      const drawerHtml = renderToString(
        <DrawerSurfaceRoot open edge={edge}>
          <DrawerSurfaceHeader edge={edge} clearCloseButton>
            <DrawerSurfaceTitle>Drawer {edge}</DrawerSurfaceTitle>
          </DrawerSurfaceHeader>
        </DrawerSurfaceRoot>,
      )

      if (edge === "left") {
        expect(drawerHtml).toContain("pe-14")
      } else if (edge === "right") {
        expect(drawerHtml).toContain("pe-12")
      } else {
        expect(drawerHtml).toContain("px-12")
      }
      expect(drawerHtml).toContain('data-has-close=""')
    }

    const sheetHtml = renderToString(
      <SheetSurfaceRoot open>
        <SheetSurfaceHeader edge="right" clearCloseButton>
          <SheetSurfaceTitle>Sheet right</SheetSurfaceTitle>
        </SheetSurfaceHeader>
      </SheetSurfaceRoot>,
    )

    expect(sheetHtml).toContain("shrink-0")
    expect(sheetHtml).toContain("pe-12")
    expect(sheetHtml).toContain('data-has-close=""')
  })
})
