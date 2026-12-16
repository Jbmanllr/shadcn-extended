import { useState } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  createSlotRegistrationStore,
  createTitleRegistryStore,
  useCachedStoreSelector,
  useSlotPresence,
  useSlotRegistrationStore,
  useTitleRegistrySelector,
  useTitleRegistryStore,
} from "@/components/ui/shadcn-extended/faceted-filter-stores"

describe("faceted-filter-stores", () => {
  describe("SSR behavior (Node environment)", () => {
    it("initializes store-backed title and slot primitives cleanly during SSR", () => {
      let observedTitleId: string | null = "unset"
      let observedHasTitle = true
      let observedHasSlot = true

      function StorePrimitivesProbe() {
        const titleStore = useTitleRegistryStore()
        observedTitleId = useTitleRegistrySelector(
          titleStore,
          (state) => state.titleId,
        )
        observedHasTitle = useTitleRegistrySelector(
          titleStore,
          (state) => state.hasMountedTitle,
        )

        const slotStore = useSlotRegistrationStore()
        observedHasSlot = useSlotPresence(slotStore)
        return (
          <span>{`${String(observedHasTitle)}:${String(observedHasSlot)}`}</span>
        )
      }

      const html = renderToString(<StorePrimitivesProbe />)
      expect(html).toContain("false:false")
      expect(observedTitleId).toBeNull()
      expect(observedHasTitle).toBe(false)
      expect(observedHasSlot).toBe(false)
    })
  })

  describe("createTitleRegistryStore and createSlotRegistrationStore", () => {
    it("notifies title subscribers only on meaningful snapshot transitions and survives same-ID handovers", () => {
      const store = createTitleRegistryStore()
      const listener = vi.fn()
      const unsubscribe = store.subscribe(listener)

      expect(store.getSnapshot()).toEqual({
        titleIds: [],
        titleId: null,
        hasMountedTitle: false,
      })
      expect(store.getServerSnapshot()).toBe(store.getSnapshot())

      const releaseAnonA = store.registerTitle()
      expect(listener).toHaveBeenCalledTimes(1)
      expect(store.getSnapshot()).toEqual({
        titleIds: [],
        titleId: null,
        hasMountedTitle: true,
      })

      const snapAfterAnonA = store.getSnapshot()
      const releaseAnonB = store.registerTitle()
      expect(listener).toHaveBeenCalledTimes(1)
      expect(store.getSnapshot()).toBe(snapAfterAnonA)

      releaseAnonA()
      releaseAnonA() // idempotent
      expect(listener).toHaveBeenCalledTimes(1)
      expect(store.getSnapshot().hasMountedTitle).toBe(true)

      releaseAnonB()
      expect(listener).toHaveBeenCalledTimes(2)
      expect(store.getSnapshot().hasMountedTitle).toBe(false)

      // Same-ID two-owner handover
      const releaseOwnerA = store.registerTitle("shared-id")
      expect(listener).toHaveBeenCalledTimes(3)
      expect(store.getSnapshot()).toEqual({
        titleIds: ["shared-id"],
        titleId: "shared-id",
        hasMountedTitle: true,
      })
      const snapWithShared = store.getSnapshot()

      const releaseOwnerB = store.registerTitle("shared-id")
      expect(listener).toHaveBeenCalledTimes(3)
      expect(store.getSnapshot()).toBe(snapWithShared)

      releaseOwnerA()
      expect(listener).toHaveBeenCalledTimes(3)
      expect(store.getSnapshot()).toBe(snapWithShared)

      const releaseSecond = store.registerTitle("secondary-id")
      expect(listener).toHaveBeenCalledTimes(4)
      expect(store.getSnapshot()).toEqual({
        titleIds: ["shared-id", "secondary-id"],
        titleId: "shared-id",
        hasMountedTitle: true,
      })

      releaseOwnerB()
      expect(listener).toHaveBeenCalledTimes(5)
      expect(store.getSnapshot()).toEqual({
        titleIds: ["secondary-id"],
        titleId: "secondary-id",
        hasMountedTitle: true,
      })

      releaseSecond()
      expect(listener).toHaveBeenCalledTimes(6)
      expect(store.getSnapshot()).toEqual({
        titleIds: [],
        titleId: null,
        hasMountedTitle: false,
      })

      unsubscribe()
    })

    it("notifies slot presence subscribers only on 0 <-> >0 transitions with zero count-above-one churn", () => {
      const store = createSlotRegistrationStore()
      const listener = vi.fn()
      const unsubscribe = store.subscribePresence(listener)

      expect(store.getHasRegistered()).toBe(false)
      expect(store.getServerHasRegistered()).toBe(false)

      const release1 = store.register()
      expect(store.getHasRegistered()).toBe(true)
      expect(listener).toHaveBeenCalledTimes(1)

      const release2 = store.register()
      const release3 = store.register()
      expect(store.getHasRegistered()).toBe(true)
      expect(listener).toHaveBeenCalledTimes(1)

      release1()
      release1() // idempotent double cleanup
      release2()
      expect(store.getHasRegistered()).toBe(true)
      expect(listener).toHaveBeenCalledTimes(1)

      release3()
      expect(store.getHasRegistered()).toBe(false)
      expect(listener).toHaveBeenCalledTimes(2)

      unsubscribe()
    })
  })

  describe("useCachedStoreSelector", () => {
    it("preserves selected object reference across re-renders with inline selectors and custom isEqual, recomputing when closure or snapshot slice changes", () => {
      interface StoreState {
        readonly id: string
        readonly count: number
      }
      interface Slice {
        readonly active: boolean
      }

      const initialSnapshot: StoreState = { id: "a", count: 1 }
      const updatedUnrelatedSnapshot: StoreState = { id: "a", count: 2 }
      const snapshots: readonly StoreState[] = [
        initialSnapshot,
        initialSnapshot,
        updatedUnrelatedSnapshot,
        updatedUnrelatedSnapshot,
        updatedUnrelatedSnapshot,
      ]
      const targetIds: readonly string[] = ["a", "a", "a", "b", "b"]
      let currentSnapshot = initialSnapshot
      const subscribe = () => () => {}
      const getSnapshot = () => currentSnapshot
      const stableSelector = vi.fn((snapshot: StoreState): Slice => ({
        active: snapshot.id === "b",
      }))
      const observed: Slice[] = []

      function SelectorProbe() {
        const [step, setStep] = useState(0)
        currentSnapshot = snapshots[step]!
        const targetId = targetIds[step]!
        const selector =
          step >= 3
            ? stableSelector
            : (snapshot: StoreState): Slice => ({
                active: snapshot.id === targetId,
              })
        const slice = useCachedStoreSelector(
          subscribe,
          getSnapshot,
          getSnapshot,
          selector,
          (a, b) => a.active === b.active,
        )
        observed.push(slice)
        if (step < snapshots.length - 1) {
          setStep(step + 1)
        }
        return <span>{String(slice.active)}</span>
      }

      const html = renderToString(<SelectorProbe />)
      expect(html).toContain("false")
      expect(observed).toHaveLength(5)
      expect(observed[0]).toEqual({ active: true })
      // Render 2: new inline selector & isEqual, identical snapshot -> same object ref
      expect(observed[1]).toBe(observed[0])
      // Render 3: new inline selector, unrelated snapshot field change -> same object ref
      expect(observed[2]).toBe(observed[0])
      // Render 4: same snapshot as render 3, updated selector closure ("a" -> "b") -> recomputed
      expect(observed[3]).toEqual({ active: false })
      expect(observed[3]).not.toBe(observed[0])
      // Render 5: same snapshot & exact same selector ref -> fast-path skips re-invoking selector
      expect(observed[4]).toBe(observed[3])
      expect(stableSelector).toHaveBeenCalledTimes(1)
    })

    it("recomputes instead of returning a suppressed cached value when isEqual tightens on the same snapshot and selector", () => {
      interface StoreState {
        readonly version: number
        readonly label: string
      }
      const snap1: StoreState = { version: 1, label: "first" }
      const snap2: StoreState = { version: 2, label: "second" }
      const alwaysTrue = () => true
      const stableSelector = vi.fn((snapshot: StoreState) => snapshot.label)

      let currentSnapshot = snap1
      const subscribe = () => () => {}
      const getSnapshot = () => currentSnapshot
      const observed: string[] = []

      function ComparatorTighteningProbe() {
        const [step, setStep] = useState(0)
        // Step 0: snap1 + alwaysTrue -> "first"
        // Step 1: snap2 + alwaysTrue -> suppressed to "first"
        // Step 2: snap2 + Object.is (tightened!) -> must recompute to "second"
        // Step 3: snap2 + Object.is (unchanged) -> fast-path hits without recomputing
        currentSnapshot = step === 0 ? snap1 : snap2
        const comparator = step < 2 ? alwaysTrue : Object.is
        const value = useCachedStoreSelector(
          subscribe,
          getSnapshot,
          getSnapshot,
          stableSelector,
          comparator,
        )
        observed.push(value)
        if (step < 3) {
          setStep(step + 1)
        }
        return <span>{value}</span>
      }

      const html = renderToString(<ComparatorTighteningProbe />)
      expect(html).toContain("second")
      expect(observed).toEqual(["first", "first", "second", "second"])
      expect(stableSelector).toHaveBeenCalledTimes(3)
    })
  })
})
