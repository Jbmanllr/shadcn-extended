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

  it("resolves registered trigger IDs via element reference and element.id fallback in findTriggerIdByElement", () => {
    const handle = createAdaptiveOverlayHandle<string>()
    const elA = { id: "dom-a" } as unknown as HTMLElement
    const elBById = { id: "row-b" } as unknown as HTMLElement
    const unknownEl = { id: "unregistered" } as unknown as HTMLElement
    const noIdEl = { id: "" } as unknown as HTMLElement

    const cleanupA = handle.registerTrigger("row-a", {
      element: elA,
      payload: "A",
    })
    const cleanupB = handle.registerTrigger("row-b", {
      payload: "B",
    })

    expect(handle.findTriggerIdByElement(elA)).toBe("row-a")
    expect(handle.findTriggerIdByElement(elBById)).toBe("row-b")
    expect(handle.findTriggerIdByElement(unknownEl)).toBeNull()
    expect(handle.findTriggerIdByElement(noIdEl)).toBeNull()
    expect(handle.findTriggerIdByElement(null)).toBeNull()
    expect(handle.findTriggerIdByElement(undefined)).toBeNull()

    cleanupA()
    cleanupB()
    expect(handle.findTriggerIdByElement(elA)).toBeNull()
    expect(handle.findTriggerIdByElement(elBById)).toBeNull()
  })

  it("tracks registered trigger IDs in insertion order and ignores stale cleanups in getTriggerIds", () => {
    const handle = createAdaptiveOverlayHandle<string>()
    expect(handle.getTriggerIds()).toEqual([])

    const cleanupA = handle.registerTrigger("alpha", { payload: "A" })
    const cleanupBOld = handle.registerTrigger("beta", { payload: "B1" })
    const cleanupC = handle.registerTrigger("gamma", { payload: "C" })
    expect(handle.getTriggerIds()).toEqual(["alpha", "beta", "gamma"])

    const cleanupBNew = handle.registerTrigger("beta", { payload: "B2" })
    cleanupBOld()
    expect(handle.getTriggerIds()).toEqual(["alpha", "beta", "gamma"])

    cleanupA()
    expect(handle.getTriggerIds()).toEqual(["beta", "gamma"])

    cleanupBNew()
    cleanupC()
    expect(handle.getTriggerIds()).toEqual([])
  })

  it("tracks activeSurface updates and avoids stale cleanup during trigger remounts", () => {
    const handle = createAdaptiveOverlayHandle<number>()
    const listener = vi.fn()
    handle.subscribe(listener)

    handle.setActiveSurface("dialog")
    expect(handle.getSnapshot().activeSurface).toBe("dialog")
    expect(listener).toHaveBeenCalledTimes(1)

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

  it("delegates imperative calls unconditionally to void root bridges in LIFO order and commits directly once all roots detach", () => {
    const handle = createAdaptiveOverlayHandle<string>()

    // Void bridge handles open/openWithPayload/close unconditionally (veto keeps store closed)
    const firstBridge = {
      open: vi.fn<(_triggerId: string | null) => void>(),
      openWithPayload: vi.fn<(_payload: string) => void>(),
      close: vi.fn<() => void>(),
    }
    const secondBridge = {
      open: vi.fn<(_triggerId: string | null) => void>(),
      openWithPayload: vi.fn<(_payload: string) => void>(),
      close: vi.fn<() => void>(),
    }

    const detachFirst = handle.attachRoot(firstBridge)
    handle.open("row-1")
    handle.openWithPayload("blocked")
    handle.close()
    expect(firstBridge.open).toHaveBeenCalledWith("row-1")
    expect(firstBridge.openWithPayload).toHaveBeenCalledWith("blocked")
    expect(firstBridge.close).toHaveBeenCalledTimes(1)
    expect(handle.isOpen).toBe(false)

    // LIFO stack: attaching a second root routes imperative calls to the latest root
    const detachSecond = handle.attachRoot(secondBridge)
    handle.openWithPayload("second-only")
    expect(secondBridge.openWithPayload).toHaveBeenCalledWith("second-only")
    expect(firstBridge.openWithPayload).toHaveBeenCalledTimes(1)
    expect(handle.isOpen).toBe(false)

    // Detaching the second root hands delegation back to the first root
    detachSecond()
    handle.open("after-handoff")
    expect(firstBridge.open).toHaveBeenLastCalledWith("after-handoff")
    expect(secondBridge.open).not.toHaveBeenCalled()
    expect(handle.isOpen).toBe(false)

    // Once all roots detach, imperative calls commit directly to the store
    detachFirst()
    handle.openWithPayload("accepted")
    expect(handle.isOpen).toBe(true)
    expect(handle.getSnapshot().payload).toBe("accepted")
    expect(handle.getSnapshot().openedWithoutTrigger).toBe(true)

    handle.close()
    expect(handle.isOpen).toBe(false)
  })

  it("updates all changed slices before notifying any listener so readers observe mutually consistent snapshots", () => {
    const handle = createAdaptiveOverlayHandle<string>()
    const observed: Array<{
      readonly fullOpen: boolean
      readonly stateOpen: boolean
      readonly metaPayload: string | undefined
      readonly surface: string | null
    }> = []

    const unsubFull = handle.subscribe(() => {
      observed.push({
        fullOpen: handle.getSnapshot().open,
        stateOpen: handle.getStateSnapshot().open,
        metaPayload: handle.getTriggerMetaSnapshot().payload,
        surface: handle.getSurfaceSnapshot().activeSurface,
      })
    })

    handle.openWithPayload("invoice-7")
    handle.setActiveSurface("sheet", "right")
    expect(observed).toEqual([
      {
        fullOpen: true,
        stateOpen: true,
        metaPayload: "invoice-7",
        surface: null,
      },
      {
        fullOpen: true,
        stateOpen: true,
        metaPayload: "invoice-7",
        surface: "sheet",
      },
    ])

    unsubFull()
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

    handle.open("row-3")
    handle.open("row-7")
    handle.close()
    expect(surfaceListener).toHaveBeenCalledTimes(0)
    expect(handle.getSurfaceSnapshot()).toBe(initialSurfaceSnap)
    expect(stateListener).toHaveBeenCalledTimes(3)

    handle.setActiveSurface("drawer", "bottom")
    expect(surfaceListener).toHaveBeenCalledTimes(1)
    expect(stateListener).toHaveBeenCalledTimes(3)
    const drawerSurfaceSnap = handle.getSurfaceSnapshot()
    expect(drawerSurfaceSnap).toEqual({
      activeSurface: "drawer",
      activeEdge: "bottom",
    })
    expect(Object.isFrozen(drawerSurfaceSnap)).toBe(true)

    handle.setActiveSurface("drawer", "bottom")
    expect(surfaceListener).toHaveBeenCalledTimes(1)
    expect(handle.getSurfaceSnapshot()).toBe(drawerSurfaceSnap)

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

    const cleanupOther = handle.registerTrigger("other-row", {
      payload: { label: "Other" },
    })
    expect(handle.getStateSnapshot().activeTriggerId).toBe("lazy-row")
    expect(handle.getStateSnapshot().payload).toBeUndefined()
    expect(stateListener).toHaveBeenCalledTimes(1)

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

    handle.open("row-1")
    expect(triggerMetaListener).toHaveBeenCalledTimes(1)
    const row1Meta = handle.getTriggerMetaSnapshot()
    expect(row1Meta).toEqual({
      payload: { id: 1 },
      activeTriggerId: "row-1",
      openedWithoutTrigger: false,
    })
    expect(Object.isFrozen(row1Meta)).toBe(true)

    handle.close()
    expect(triggerMetaListener).toHaveBeenCalledTimes(1)
    expect(handle.getTriggerMetaSnapshot()).toBe(row1Meta)

    handle.open("row-2")
    expect(triggerMetaListener).toHaveBeenCalledTimes(2)
    expect(handle.getTriggerMetaSnapshot()).toEqual({
      payload: { id: 2 },
      activeTriggerId: "row-2",
      openedWithoutTrigger: false,
    })

    const cleanupRow2Updated = handle.registerTrigger("row-2", {
      payload: { id: 20 },
    })
    expect(triggerMetaListener).toHaveBeenCalledTimes(3)
    expect(handle.getTriggerMetaSnapshot().payload).toEqual({ id: 20 })

    handle.openWithPayload({ id: 99 })
    expect(triggerMetaListener).toHaveBeenCalledTimes(4)
    expect(handle.getTriggerMetaSnapshot()).toEqual({
      payload: { id: 99 },
      activeTriggerId: null,
      openedWithoutTrigger: true,
    })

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

    const c2 = handle.registerTrigger("row-a", {
      payload: { id: "a", tags: ["urgent"], meta: { label: "Invoice #42" } },
    })
    expect(stateListener).toHaveBeenCalledTimes(1)
    expect(triggerMetaListener).toHaveBeenCalledTimes(1)
    expect(handle.getStateSnapshot()).toBe(snapAfterOpen)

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
