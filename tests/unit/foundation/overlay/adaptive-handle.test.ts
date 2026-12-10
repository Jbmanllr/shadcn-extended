import { describe, expect, it, vi } from "vitest"

import { createAdaptiveOverlayHandle } from "@/lib/adaptive-handle"

describe("createAdaptiveOverlayHandle", () => {
  it("starts closed with a frozen deterministic initial snapshot and SSR server snapshot", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly id: number }>()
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
    const handle = createAdaptiveOverlayHandle<RowPayload>()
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
    const handle = createAdaptiveOverlayHandle<string>()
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

  it("does not poison getPrimitiveHandle cache when an earlier factory returns undefined", () => {
    const handle = createAdaptiveOverlayHandle<string>()
    const emptyPeek = vi.fn(
      () => undefined as { readonly kind: string } | undefined,
    )
    const realAdapter = { kind: "sheet-adapter" }
    const adapterFactory = vi.fn(() => realAdapter)

    expect(
      handle.getPrimitiveHandle("sheet-adapter", emptyPeek),
    ).toBeUndefined()
    expect(handle.getPrimitiveHandle("sheet-adapter", adapterFactory)).toBe(
      realAdapter,
    )
    expect(handle.getPrimitiveHandle("sheet-adapter", emptyPeek)).toBe(
      realAdapter,
    )
    expect(adapterFactory).toHaveBeenCalledTimes(1)
  })

  it("tracks activeSurface updates and avoids stale cleanup during trigger remounts", () => {
    const handle = createAdaptiveOverlayHandle<number>()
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
    const handle = createAdaptiveOverlayHandle<string>()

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
    const handle = createAdaptiveOverlayHandle<string>()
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

  it("isolates surface-slice and state-slice subscriptions from bulk trigger mounts and open/close fan-out", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly id: number }>()
    const surfaceListener = vi.fn()
    const stateListener = vi.fn()
    const fullListener = vi.fn()

    const unsubSurface = handle.subscribeSurface(surfaceListener)
    const unsubState = handle.subscribeState(stateListener)
    const unsubFull = handle.subscribe(fullListener)

    const initialSurfaceSnap = handle.getSurfaceSnapshot()
    const initialStateSnap = handle.getStateSnapshot()
    expect(Object.isFrozen(initialSurfaceSnap)).toBe(true)
    expect(Object.isFrozen(initialStateSnap)).toBe(true)
    expect(handle.getServerSurfaceSnapshot()).toEqual({
      activeSurface: null,
      activeEdge: null,
    })
    expect(handle.getServerStateSnapshot()).toEqual({
      open: false,
      payload: undefined,
      activeTriggerId: null,
      openedWithoutTrigger: false,
    })

    // Bulk-mounting 25 triggers triggers zero surface/state notifications (eliminating O(N^2) storms)
    const cleanups: Array<() => void> = []
    for (let i = 0; i < 25; i += 1) {
      cleanups.push(handle.registerTrigger(`row-${i}`, { payload: { id: i } }))
    }

    expect(handle.getSnapshot().triggerCount).toBe(25)
    expect(surfaceListener).toHaveBeenCalledTimes(0)
    expect(stateListener).toHaveBeenCalledTimes(0)
    expect(fullListener).toHaveBeenCalledTimes(25)
    expect(handle.getSurfaceSnapshot()).toBe(initialSurfaceSnap)
    expect(handle.getStateSnapshot()).toBe(initialStateSnap)

    // Open/close/payload transitions notify state listeners but keep surface slice referentially identical
    handle.open("row-3")
    handle.open("row-7")
    handle.close()
    expect(surfaceListener).toHaveBeenCalledTimes(0)
    expect(handle.getSurfaceSnapshot()).toBe(initialSurfaceSnap)
    expect(stateListener).toHaveBeenCalledTimes(3)

    // Surface/edge change notifies surface listeners once and does NOT notify state listeners
    handle.setActiveSurface("drawer", "bottom")
    expect(surfaceListener).toHaveBeenCalledTimes(1)
    expect(stateListener).toHaveBeenCalledTimes(3)
    const drawerSurfaceSnap = handle.getSurfaceSnapshot()
    expect(drawerSurfaceSnap).toEqual({
      activeSurface: "drawer",
      activeEdge: "bottom",
    })
    expect(Object.isFrozen(drawerSurfaceSnap)).toBe(true)

    // No-op surface update preserves identity and emits zero notifications
    handle.setActiveSurface("drawer", "bottom")
    expect(surfaceListener).toHaveBeenCalledTimes(1)
    expect(handle.getSurfaceSnapshot()).toBe(drawerSurfaceSnap)

    // Unmounting all 25 triggers emits zero surface/state notifications
    for (const cleanup of cleanups) {
      cleanup()
    }
    expect(surfaceListener).toHaveBeenCalledTimes(1)
    expect(stateListener).toHaveBeenCalledTimes(3)

    unsubSurface()
    unsubState()
    unsubFull()
  })

  it("preserves initial activeTriggerId before lazy trigger registration and surfaces payload upon registration", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly label: string }>()
    const stateListener = vi.fn()
    const unsubState = handle.subscribeState(stateListener)

    // Root seeds defaultOpen + defaultTriggerId before the trigger mounts
    handle.syncState({
      open: true,
      activeTriggerId: "lazy-row",
      openedWithoutTrigger: false,
      payload: undefined,
    })

    expect(handle.getStateSnapshot()).toEqual({
      open: true,
      activeTriggerId: "lazy-row",
      openedWithoutTrigger: false,
      payload: undefined,
    })
    expect(stateListener).toHaveBeenCalledTimes(1)

    // Unrelated trigger mounting does not overwrite activeTriggerId or notify state
    const cleanupOther = handle.registerTrigger("other-row", {
      payload: { label: "Other" },
    })
    expect(handle.getStateSnapshot().activeTriggerId).toBe("lazy-row")
    expect(handle.getStateSnapshot().payload).toBeUndefined()
    expect(stateListener).toHaveBeenCalledTimes(1)

    // Matching lazy trigger mounts -> payload becomes available immediately
    const cleanupLazy = handle.registerTrigger("lazy-row", {
      payload: { label: "Lazy payload" },
    })
    expect(handle.getStateSnapshot()).toEqual({
      open: true,
      activeTriggerId: "lazy-row",
      openedWithoutTrigger: false,
      payload: { label: "Lazy payload" },
    })
    expect(stateListener).toHaveBeenCalledTimes(2)

    // Surface swap preserves activeTriggerId and payload
    handle.setActiveSurface("sheet", "right")
    expect(handle.getStateSnapshot()).toEqual({
      open: true,
      activeTriggerId: "lazy-row",
      openedWithoutTrigger: false,
      payload: { label: "Lazy payload" },
    })

    cleanupOther()
    cleanupLazy()
    unsubState()
  })

  it("seeds defaultTriggerId immediately when a matching trigger is registered eagerly before syncState", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly label: string }>()
    const stateListener = vi.fn()
    const unsubState = handle.subscribeState(stateListener)

    // Eager trigger registers BEFORE root seeds defaultOpen + defaultTriggerId
    const cleanupEager = handle.registerTrigger("eager-row", {
      payload: { label: "Eager payload" },
    })
    const registered = handle.getTrigger("eager-row")
    expect(registered?.payload).toEqual({ label: "Eager payload" })

    handle.syncState({
      open: true,
      activeTriggerId: "eager-row",
      openedWithoutTrigger: false,
      payload: registered?.payload,
    })

    expect(handle.getStateSnapshot()).toEqual({
      open: true,
      activeTriggerId: "eager-row",
      openedWithoutTrigger: false,
      payload: { label: "Eager payload" },
    })
    expect(stateListener).toHaveBeenCalledTimes(1)

    cleanupEager()
    unsubState()
  })

  it("isolates trigger-metadata slice notifications from open, surface, and triggerCount updates", () => {
    const handle = createAdaptiveOverlayHandle<{ readonly id: number }>()
    const triggerMetaListener = vi.fn()
    const stateListener = vi.fn()

    const unsubTriggerMeta = handle.subscribeTriggerMeta(triggerMetaListener)
    const unsubState = handle.subscribeState(stateListener)

    const initialMeta = handle.getTriggerMetaSnapshot()
    const serverMeta = handle.getServerTriggerMetaSnapshot()
    expect(initialMeta).toEqual({
      payload: undefined,
      activeTriggerId: null,
      openedWithoutTrigger: false,
    })
    expect(serverMeta).toEqual(initialMeta)
    expect(Object.isFrozen(initialMeta)).toBe(true)
    expect(Object.isFrozen(serverMeta)).toBe(true)

    const cleanupRow1 = handle.registerTrigger("row-1", { payload: { id: 1 } })
    const cleanupRow2 = handle.registerTrigger("row-2", { payload: { id: 2 } })
    handle.setActiveSurface("dialog")

    // Pure open echo via syncState({ open }) must NOT notify trigger-meta listeners
    handle.syncState({ open: true })
    handle.syncState({ open: false })
    expect(triggerMetaListener).toHaveBeenCalledTimes(0)
    expect(handle.getTriggerMetaSnapshot()).toBe(initialMeta)
    expect(stateListener).toHaveBeenCalledTimes(2)

    // Opening via trigger updates payload + activeTriggerId -> notifies trigger-meta once
    handle.open("row-1")
    expect(triggerMetaListener).toHaveBeenCalledTimes(1)
    const row1Meta = handle.getTriggerMetaSnapshot()
    expect(row1Meta).toEqual({
      payload: { id: 1 },
      activeTriggerId: "row-1",
      openedWithoutTrigger: false,
    })
    expect(Object.isFrozen(row1Meta)).toBe(true)

    // Closing only changes open -> zero trigger-meta notifications, snapshot identity preserved
    handle.close()
    expect(triggerMetaListener).toHaveBeenCalledTimes(1)
    expect(handle.getTriggerMetaSnapshot()).toBe(row1Meta)

    // Switching trigger updates activeTriggerId & payload -> notifies trigger-meta
    handle.open("row-2")
    expect(triggerMetaListener).toHaveBeenCalledTimes(2)
    expect(handle.getTriggerMetaSnapshot()).toEqual({
      payload: { id: 2 },
      activeTriggerId: "row-2",
      openedWithoutTrigger: false,
    })

    // Updating registered payload of active trigger live notifies trigger-meta
    const cleanupRow2Updated = handle.registerTrigger("row-2", {
      payload: { id: 20 },
    })
    expect(triggerMetaListener).toHaveBeenCalledTimes(3)
    expect(handle.getTriggerMetaSnapshot().payload).toEqual({ id: 20 })

    // Opening with explicit payload sets openedWithoutTrigger -> notifies trigger-meta
    handle.openWithPayload({ id: 99 })
    expect(triggerMetaListener).toHaveBeenCalledTimes(4)
    expect(handle.getTriggerMetaSnapshot()).toEqual({
      payload: { id: 99 },
      activeTriggerId: null,
      openedWithoutTrigger: true,
    })

    // Server snapshot stays clean
    expect(handle.getServerTriggerMetaSnapshot()).toEqual({
      payload: undefined,
      activeTriggerId: null,
      openedWithoutTrigger: false,
    })

    cleanupRow1()
    cleanupRow2()
    cleanupRow2Updated()
    unsubTriggerMeta()
    unsubState()
  })

  it("suppresses redundant state commits when registerTrigger receives structurally equivalent inline payloads", () => {
    interface RowPayload {
      readonly id: string
      readonly tags: readonly string[]
      readonly meta: { readonly label: string }
    }
    const handle = createAdaptiveOverlayHandle<RowPayload>()
    const stateListener = vi.fn()
    const triggerMetaListener = vi.fn()
    const unsubState = handle.subscribeState(stateListener)
    const unsubMeta = handle.subscribeTriggerMeta(triggerMetaListener)

    const c1 = handle.registerTrigger("row-a", {
      payload: { id: "a", tags: ["urgent"], meta: { label: "Invoice #42" } },
    })
    handle.open("row-a")
    expect(stateListener).toHaveBeenCalledTimes(1)
    expect(triggerMetaListener).toHaveBeenCalledTimes(1)
    const snapAfterOpen = handle.getStateSnapshot()

    // Re-register active trigger with a fresh inline object literal carrying identical fields
    const c2 = handle.registerTrigger("row-a", {
      payload: { id: "a", tags: ["urgent"], meta: { label: "Invoice #42" } },
    })
    expect(stateListener).toHaveBeenCalledTimes(1)
    expect(triggerMetaListener).toHaveBeenCalledTimes(1)
    expect(handle.getStateSnapshot()).toBe(snapAfterOpen)

    // Genuine field change notifies subscribers once
    const c3 = handle.registerTrigger("row-a", {
      payload: { id: "a", tags: ["paid"], meta: { label: "Invoice #42" } },
    })
    expect(stateListener).toHaveBeenCalledTimes(2)
    expect(triggerMetaListener).toHaveBeenCalledTimes(2)
    expect(handle.getStateSnapshot().payload?.tags).toEqual(["paid"])

    c1()
    c2()
    c3()
    unsubState()
    unsubMeta()
  })
})
