import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it, vi } from "vitest"

import { createResponsiveOverlayHandle } from "@/lib/responsive-overlay-handle"

const currentDir = path.dirname(fileURLToPath(import.meta.url))
const handleModulePath = path.resolve(
  currentDir,
  "../../../registry/base/lib/responsive-overlay-handle.ts",
)

describe("createResponsiveOverlayHandle", () => {
  it("contains zero static @base-ui/react/* imports", () => {
    const source = fs.readFileSync(handleModulePath, "utf8")
    expect(source).not.toMatch(/["']@base-ui\/react(?:\/[^"']*)?["']/)
  })

  it("starts closed with a frozen deterministic initial snapshot and SSR server snapshot", () => {
    const handle = createResponsiveOverlayHandle<{ readonly id: number }>()
    const snapshot = handle.getSnapshot()
    const serverSnapshot = handle.getServerSnapshot()

    expect(handle.isOpen).toBe(false)
    expect(snapshot).toEqual({
      open: false,
      payload: undefined,
      activeTriggerId: null,
      openedWithoutTrigger: false,
      activeSurface: null,
      activeEdge: null,
      triggerCount: 0,
    })
    expect(Object.isFrozen(snapshot)).toBe(true)
    expect(serverSnapshot).toEqual(snapshot)
    expect(Object.isFrozen(serverSnapshot)).toBe(true)
  })

  it("transitions cleanly across open(triggerId), open(null), openWithPayload(payload), and close()", () => {
    type RowPayload = { readonly rowId: string }
    const handle = createResponsiveOverlayHandle<RowPayload>()
    const listener = vi.fn()
    const unsubscribe = handle.subscribe(listener)

    const cleanupRow1 = handle.registerTrigger("row-1", {
      payload: { rowId: "r1" },
    })
    const cleanupRow2 = handle.registerTrigger("row-2", {
      payload: { rowId: "r2" },
    })
    expect(handle.getSnapshot().triggerCount).toBe(2)
    expect(listener).toHaveBeenCalledTimes(2)

    // Open by trigger id -> reads registered payload, marks trigger-associated
    handle.open("row-1")
    expect(handle.isOpen).toBe(true)
    expect(handle.getSnapshot()).toEqual({
      open: true,
      payload: { rowId: "r1" },
      activeTriggerId: "row-1",
      openedWithoutTrigger: false,
      activeSurface: null,
      activeEdge: null,
      triggerCount: 2,
    })
    expect(listener).toHaveBeenCalledTimes(3)

    // Switch trigger while open -> updates activeTriggerId and payload
    handle.open("row-2")
    expect(handle.getSnapshot()).toEqual({
      open: true,
      payload: { rowId: "r2" },
      activeTriggerId: "row-2",
      openedWithoutTrigger: false,
      activeSurface: null,
      activeEdge: null,
      triggerCount: 2,
    })
    expect(listener).toHaveBeenCalledTimes(4)

    // Open with explicit payload without trigger
    handle.openWithPayload({ rowId: "imperative" })
    expect(handle.getSnapshot()).toEqual({
      open: true,
      payload: { rowId: "imperative" },
      activeTriggerId: null,
      openedWithoutTrigger: true,
      activeSurface: null,
      activeEdge: null,
      triggerCount: 2,
    })
    expect(listener).toHaveBeenCalledTimes(5)

    // Open with null trigger -> clears trigger association and payload
    handle.open(null)
    expect(handle.getSnapshot()).toEqual({
      open: true,
      payload: undefined,
      activeTriggerId: null,
      openedWithoutTrigger: true,
      activeSurface: null,
      activeEdge: null,
      triggerCount: 2,
    })
    expect(listener).toHaveBeenCalledTimes(6)

    // Close -> marks closed and stays deterministic on repeated close()
    handle.close()
    expect(handle.isOpen).toBe(false)
    expect(handle.getSnapshot().open).toBe(false)
    expect(listener).toHaveBeenCalledTimes(7)

    handle.close()
    expect(listener).toHaveBeenCalledTimes(7)

    // Server snapshot stays closed even while client store is open
    handle.openWithPayload({ rowId: "still-closed-on-server" })
    expect(handle.getServerSnapshot().open).toBe(false)
    expect(handle.getServerSnapshot().payload).toBeUndefined()
    expect(handle.getServerSnapshot().triggerCount).toBe(0)

    unsubscribe()
    cleanupRow1()
    cleanupRow2()
    expect(handle.getTrigger("row-1")).toBeUndefined()
    expect(handle.getTrigger("row-2")).toBeUndefined()
    expect(handle.getSnapshot().triggerCount).toBe(0)
  })

  it("allocates private per-Surface primitive handles lazily and caches them by Surface key", () => {
    const handle = createResponsiveOverlayHandle<string>()
    const dialogFactory = vi.fn(() => ({ kind: "dialog-handle" }))
    const drawerFactory = vi.fn(() => ({ kind: "drawer-handle" }))

    const dialogFirst = handle.getPrimitiveHandle("dialog", dialogFactory)
    const dialogSecond = handle.getPrimitiveHandle("dialog", dialogFactory)
    const drawerFirst = handle.getPrimitiveHandle("drawer", drawerFactory)

    expect(dialogFactory).toHaveBeenCalledTimes(1)
    expect(drawerFactory).toHaveBeenCalledTimes(1)
    expect(dialogFirst).toBe(dialogSecond)
    expect(dialogFirst).not.toBe(drawerFirst)
  })

  it("tracks activeSurface updates and avoids stale cleanup during trigger remounts", () => {
    const handle = createResponsiveOverlayHandle<number>()
    const listener = vi.fn()
    handle.subscribe(listener)

    handle.setActiveSurface("dialog")
    expect(handle.getSnapshot().activeSurface).toBe("dialog")
    expect(listener).toHaveBeenCalledTimes(1)

    // Setting same surface is a no-op
    handle.setActiveSurface("dialog")
    expect(listener).toHaveBeenCalledTimes(1)

    // Remount race: new registration supersedes old before old cleanup fires
    const oldCleanup = handle.registerTrigger("t1", { payload: 1 })
    const newCleanup = handle.registerTrigger("t1", { payload: 2 })
    oldCleanup()
    expect(handle.getTrigger("t1")?.payload).toBe(2)

    newCleanup()
    expect(handle.getTrigger("t1")).toBeUndefined()
  })

  it("delegates imperative calls to an attached root bridge and falls back when unhandled", () => {
    const handle = createResponsiveOverlayHandle<string>()

    // Bridge handles openWithPayload (simulating onOpenChange veto -> store stays closed)
    const vetoBridge = {
      open: vi.fn(() => true),
      openWithPayload: vi.fn(() => true),
      close: vi.fn(() => true),
    }
    const detachVeto = handle.attachRoot(vetoBridge)
    handle.openWithPayload("blocked")
    expect(vetoBridge.openWithPayload).toHaveBeenCalledWith("blocked")
    expect(handle.isOpen).toBe(false)
    detachVeto()

    // Bridge returns false (simulating unattached primitive handle) -> store commits directly
    const fallbackBridge = {
      open: vi.fn(() => false),
      openWithPayload: vi.fn(() => false),
      close: vi.fn(() => false),
    }
    const detachFallback = handle.attachRoot(fallbackBridge)
    handle.openWithPayload("accepted")
    expect(handle.isOpen).toBe(true)
    expect(handle.getSnapshot().payload).toBe("accepted")
    expect(handle.getSnapshot().openedWithoutTrigger).toBe(true)

    handle.close()
    expect(handle.isOpen).toBe(false)
    detachFallback()
  })

  it("tracks activeEdge alongside activeSurface and snapshots listeners safely during notification", () => {
    const handle = createResponsiveOverlayHandle<string>()
    const calls: string[] = []
    const secondRef: { unsub?: () => void } = {}

    const unsubFirst = handle.subscribe(() => {
      calls.push("first")
      // Unsubscribing a sibling listener during notification must not throw or notify removed sibling.
      secondRef.unsub?.()
    })
    secondRef.unsub = handle.subscribe(() => {
      calls.push("second")
    })
    const unsubThird = handle.subscribe(() => {
      calls.push("third")
    })

    handle.setActiveSurface("drawer", "bottom")
    expect(handle.getSnapshot().activeSurface).toBe("drawer")
    expect(handle.getSnapshot().activeEdge).toBe("bottom")
    expect(calls).toEqual(["first", "third"])

    // Switching to non-edge surface clears activeEdge to null.
    handle.setActiveSurface("dialog")
    expect(handle.getSnapshot().activeSurface).toBe("dialog")
    expect(handle.getSnapshot().activeEdge).toBeNull()

    unsubFirst()
    unsubThird()
  })
})
