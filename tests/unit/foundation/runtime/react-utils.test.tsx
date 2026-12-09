import {
  createContext,
  isValidElement,
  useEffect,
  useState,
  type ReactElement,
  type Ref,
} from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  createSlotRegistrationStore,
  createTitleRegistryStore,
  getRenderElementId,
  mergeRefs,
  observeElementIdAttribute,
  renderInOptionalSlot,
  scheduleDoubleAnimationFrame,
  useCachedStoreSelector,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
  useSlotPresence,
  useSlotRegistrationCounter,
  useSlotRegistrationStore,
  useSyncedFallbackRender,
  useSyncedRenderElementId,
  useTitleRegistry,
  useTitleRegistrySelector,
  useTitleRegistrySnapshot,
  useTitleRegistryStore,
  type SlotRegistrationCounterResult,
  type SyncedRenderElementIdResult,
  type TitleRegistryResult,
} from "@/lib/react-utils"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("ReactUtils", () => {
  describe("mergeRefs", () => {
    it("invokes React 19 cleanup functions directly without calling ref(null), and falls back to ref(null) for void refs", () => {
      const cleanupSpy = vi.fn()
      const react19CallbackRef = vi.fn(() => cleanupSpy)
      const legacyCallbackRef = vi.fn()
      const objectRef: { current: string | null } = { current: null }

      const merged = mergeRefs<string>(
        react19CallbackRef,
        legacyCallbackRef,
        objectRef,
        undefined,
        null,
      )

      const cleanup = merged("node-1")
      expect(react19CallbackRef).toHaveBeenCalledTimes(1)
      expect(react19CallbackRef).toHaveBeenCalledWith("node-1")
      expect(legacyCallbackRef).toHaveBeenCalledTimes(1)
      expect(legacyCallbackRef).toHaveBeenCalledWith("node-1")
      expect(objectRef.current).toBe("node-1")

      cleanup()
      expect(cleanupSpy).toHaveBeenCalledTimes(1)
      expect(react19CallbackRef).toHaveBeenCalledTimes(1)
      expect(legacyCallbackRef).toHaveBeenCalledTimes(2)
      expect(legacyCallbackRef).toHaveBeenLastCalledWith(null)
      expect(objectRef.current).toBeNull()
    })

    it("does not invoke redundant ref(null) cleanups when attached directly with null", () => {
      const legacyCallbackRef = vi.fn()
      const objectRef: { current: string | null } = { current: "stale" }

      const merged = mergeRefs<string>(legacyCallbackRef, objectRef)
      const cleanup = merged(null)

      expect(legacyCallbackRef).toHaveBeenCalledTimes(1)
      expect(legacyCallbackRef).toHaveBeenCalledWith(null)
      expect(objectRef.current).toBeNull()

      cleanup()
      expect(legacyCallbackRef).toHaveBeenCalledTimes(1)
    })
  })

  describe("SSR behavior (Node environment)", () => {
    it("resolves useIsomorphicLayoutEffect to useEffect in Node SSR without warnings", () => {
      expect(typeof window).toBe("undefined")
      expect(useIsomorphicLayoutEffect).toBe(useEffect)

      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
      const effectSpy = vi.fn()

      function SsrComponent() {
        useIsomorphicLayoutEffect(() => {
          effectSpy()
        }, [])
        return <div>ssr-ok</div>
      }

      try {
        const html = renderToString(<SsrComponent />)
        expect(html).toContain("ssr-ok")
        expect(effectSpy).not.toHaveBeenCalled()
        expect(warnSpy).not.toHaveBeenCalled()
        expect(errorSpy).not.toHaveBeenCalled()
      } finally {
        warnSpy.mockRestore()
        errorSpy.mockRestore()
      }
    })

    it("renders useMergedRefs cleanly in Node SSR and produces a working ref merger", () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
      const cleanupSpy = vi.fn()
      const callbackRef: Ref<string> = vi.fn(() => cleanupSpy)
      const objectRef: { current: string | null } = { current: null }
      let capturedRef: ((value: string | null) => () => void) | null = null

      function RefConsumer() {
        capturedRef = useMergedRefs<string>(callbackRef, objectRef)
        return <span>merged-ref-ssr</span>
      }

      try {
        const html = renderToString(<RefConsumer />)
        expect(html).toContain("merged-ref-ssr")
        expect(warnSpy).not.toHaveBeenCalled()
        expect(errorSpy).not.toHaveBeenCalled()
      } finally {
        warnSpy.mockRestore()
        errorSpy.mockRestore()
      }

      expect(typeof capturedRef).toBe("function")
      const detach = capturedRef!("value-a")
      expect(objectRef.current).toBe("value-a")
      detach()
      expect(cleanupSpy).toHaveBeenCalledTimes(1)
      expect(objectRef.current).toBeNull()
    })

    it("extracts non-empty static ids from element-form render props in getRenderElementId", () => {
      expect(getRenderElementId(<h4 id="custom-heading" />)).toBe(
        "custom-heading",
      )
      expect(getRenderElementId(<h4 id="" />)).toBeUndefined()
      expect(getRenderElementId(<h4 />)).toBeUndefined()
      expect(
        getRenderElementId((props: object) => <h4 {...props} />),
      ).toBeUndefined()
      expect(getRenderElementId(undefined)).toBeUndefined()
      expect(getRenderElementId("not-an-element")).toBeUndefined()
    })

    it("resolves fallbackId precedence and composes caller refs cleanly in useSyncedRenderElementId during SSR", () => {
      const cleanupSpy = vi.fn()
      const callerRef = vi.fn(() => cleanupSpy)
      let capturedFromRender: SyncedRenderElementIdResult<HTMLHeadingElement> | null =
        null
      let capturedFromIdProp: SyncedRenderElementIdResult<HTMLHeadingElement> | null =
        null
      let capturedFromFallback: SyncedRenderElementIdResult<HTMLHeadingElement> | null =
        null

      function SyncedIdProbe() {
        capturedFromRender = useSyncedRenderElementId<HTMLHeadingElement>({
          render: <h4 id="render-id" />,
          id: "prop-id",
          fallbackId: "ctx-id",
          ref: callerRef,
        })
        capturedFromIdProp = useSyncedRenderElementId<HTMLHeadingElement>({
          render: <h4 />,
          id: "prop-id",
          fallbackId: "ctx-id",
        })
        capturedFromFallback = useSyncedRenderElementId<HTMLHeadingElement>({
          fallbackId: "ctx-id",
          ready: false,
        })
        return <h4 id={capturedFromRender.fallbackId}>title</h4>
      }

      const html = renderToString(<SyncedIdProbe />)
      expect(html).toContain('id="render-id"')
      expect(capturedFromRender!.fallbackId).toBe("render-id")
      expect(capturedFromRender!.syncedId).toBe("render-id")
      expect(capturedFromIdProp!.fallbackId).toBe("prop-id")
      expect(capturedFromIdProp!.syncedId).toBe("prop-id")
      expect(capturedFromFallback!.fallbackId).toBe("ctx-id")
      expect(capturedFromFallback!.syncedId).toBe("ctx-id")

      const detach = capturedFromRender!.ref(
        {} as unknown as HTMLHeadingElement,
      )
      expect(callerRef).toHaveBeenCalledTimes(1)
      detach()
      expect(cleanupSpy).toHaveBeenCalledTimes(1)
    })

    it("passes render through unchanged when syncedId equals fallbackId, rewrites divergent function/element render ids to fallbackId, and preserves memoized identity", () => {
      const renderFn = vi.fn(
        (
          props: Record<string, unknown>,
          state: { readonly active: boolean },
        ) => (
          <h4 data-active={String(state.active)} {...props}>
            fn
          </h4>
        ),
      )
      const renderEl = (
        <h4 id="override-id" data-role="heading">
          el
        </h4>
      )

      const steps: ReadonlyArray<{
        readonly fallbackId: string
        readonly syncedId: string
      }> = [
        { fallbackId: "fb-1", syncedId: "fb-1" },
        { fallbackId: "fb-1", syncedId: "dom-1" },
        { fallbackId: "fb-1", syncedId: "dom-1" },
        { fallbackId: "fb-2", syncedId: "dom-1" },
      ]

      const observedFns: Array<typeof renderFn> = []
      const observedEls: Array<
        ReactElement<{ readonly id?: string; readonly "data-role"?: string }>
      > = []
      const observedUndefined: Array<undefined> = []

      function FallbackRenderProbe() {
        const [step, setStep] = useState(0)
        const current = steps[step]!
        observedFns.push(
          useSyncedFallbackRender(
            renderFn,
            current.fallbackId,
            current.syncedId,
          ),
        )
        observedEls.push(
          useSyncedFallbackRender(
            renderEl,
            current.fallbackId,
            current.syncedId,
          ),
        )
        observedUndefined.push(
          useSyncedFallbackRender(
            undefined,
            current.fallbackId,
            current.syncedId,
          ),
        )
        if (step < steps.length - 1) {
          setStep(step + 1)
        }
        return <span>ok</span>
      }

      renderToString(<FallbackRenderProbe />)

      // Same ID: exact identity passthrough
      expect(observedFns[0]).toBe(renderFn)
      expect(observedEls[0]).toBe(renderEl)
      expect(observedUndefined[0]).toBeUndefined()

      // Divergent ID: function-form receives fallbackId while preserving other props & state
      expect(observedFns[1]).not.toBe(renderFn)
      const renderedFromFn = observedFns[1]!(
        { id: "dom-1", className: "title" },
        { active: true },
      )
      expect(renderFn).toHaveBeenCalledWith(
        { id: "fb-1", className: "title" },
        { active: true },
      )
      expect(isValidElement(renderedFromFn)).toBe(true)

      // Divergent ID: element-form cloned with fallbackId while preserving other props
      expect(observedEls[1]).not.toBe(renderEl)
      expect(observedEls[1]!.props.id).toBe("fb-1")
      expect(observedEls[1]!.props["data-role"]).toBe("heading")

      // Divergent ID: undefined stays undefined
      expect(observedUndefined[1]).toBeUndefined()

      // Memoized stability across re-render with unchanged (render, fallbackId, syncedId)
      expect(observedFns[2]).toBe(observedFns[1])
      expect(observedEls[2]).toBe(observedEls[1])

      // Recomputes when fallbackId changes
      expect(observedFns[3]).not.toBe(observedFns[2])
      expect(observedEls[3]).not.toBe(observedEls[2])
      expect(observedEls[3]!.props.id).toBe("fb-2")
    })

    it("initializes useTitleRegistry cleanly during SSR and memoizes its returned object across unchanged re-renders", () => {
      const captured: TitleRegistryResult[] = []

      function RegistryProbe() {
        const [step, setStep] = useState(0)
        const registry = useTitleRegistry()
        captured.push(registry)
        if (step === 0) {
          setStep(1)
        }
        return <span>{String(registry.hasMountedTitle)}</span>
      }

      const html = renderToString(<RegistryProbe />)
      expect(html).toContain("false")
      expect(captured).toHaveLength(2)
      expect(captured[0]!.titleIds).toEqual([])
      expect(captured[0]!.titleId).toBeNull()
      expect(captured[0]!.hasMountedTitle).toBe(false)
      expect(typeof captured[0]!.registerTitle).toBe("function")
      expect(captured[1]).toBe(captured[0])
    })

    it("initializes store-backed title and slot primitives cleanly during SSR", () => {
      let observedTitleId: string | null = "unset"
      let observedHasTitle = true
      let observedHasSlot = true

      function StorePrimitivesProbe() {
        const titleStore = useTitleRegistryStore()
        const snapshot = useTitleRegistrySnapshot(titleStore)
        observedTitleId = useTitleRegistrySelector(
          titleStore,
          (state) => state.titleId,
        )
        observedHasTitle = snapshot.hasMountedTitle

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

      // Anonymous title 1 -> notifies (hasMountedTitle: false -> true)
      const releaseAnonA = store.registerTitle()
      expect(listener).toHaveBeenCalledTimes(1)
      expect(store.getSnapshot()).toEqual({
        titleIds: [],
        titleId: null,
        hasMountedTitle: true,
      })

      // Anonymous title 2 -> ZERO notifications (snapshot unchanged)
      const snapAfterAnonA = store.getSnapshot()
      const releaseAnonB = store.registerTitle()
      expect(listener).toHaveBeenCalledTimes(1)
      expect(store.getSnapshot()).toBe(snapAfterAnonA)

      // Release anonymous 1 while anonymous 2 remains -> ZERO notifications
      releaseAnonA()
      releaseAnonA() // idempotent
      expect(listener).toHaveBeenCalledTimes(1)
      expect(store.getSnapshot().hasMountedTitle).toBe(true)

      // Release anonymous 2 -> notifies back to empty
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

      // Second distinct ID notifies and preserves primary order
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

      // 0 -> 1 notifies
      const release1 = store.register()
      expect(store.getHasRegistered()).toBe(true)
      expect(listener).toHaveBeenCalledTimes(1)

      // 1 -> 2 -> 3 -> 2 -> 1 fires ZERO notifications
      const release2 = store.register()
      const release3 = store.register()
      expect(store.getHasRegistered()).toBe(true)
      expect(listener).toHaveBeenCalledTimes(1)

      release1()
      release1() // idempotent double cleanup
      release2()
      expect(store.getHasRegistered()).toBe(true)
      expect(listener).toHaveBeenCalledTimes(1)

      // 1 -> 0 notifies
      release3()
      expect(store.getHasRegistered()).toBe(false)
      expect(listener).toHaveBeenCalledTimes(2)

      unsubscribe()
    })
  })

  describe("renderInOptionalSlot, useSlotRegistrationCounter, and useRequiredContext", () => {
    it("renders inline when no slot portal is needed or during SSR, returns null on client Pass 1 before slot mounts, and creates a portal when targetSlot is attached", () => {
      const content = <span>slot-body</span>

      // Inline when needsSlotPortal is false
      expect(renderInOptionalSlot(content, false, null)).toBe(content)

      // SSR fallback (document is undefined): renders inline even when targetSlot is null
      expect(typeof document).toBe("undefined")
      expect(renderInOptionalSlot(content, true, null)).toBe(content)
      expect(renderInOptionalSlot(content, true, undefined)).toBe(content)

      // Client Pass 1 (document defined, targetSlot still null): returns null to avoid inline->portal remount
      vi.stubGlobal("document", {})
      expect(renderInOptionalSlot(content, true, null)).toBeNull()
      expect(renderInOptionalSlot(content, true, undefined)).toBeNull()

      // Client Pass 2 (targetSlot mounted): returns a React portal targeting targetSlot
      const fakeSlot = { nodeType: 1 } as unknown as HTMLDivElement
      const portal = renderInOptionalSlot(content, true, fakeSlot) as {
        readonly $$typeof?: symbol
        readonly containerInfo?: unknown
        readonly children?: unknown
      }
      expect(portal.$$typeof).toBe(Symbol.for("react.portal"))
      expect(portal.containerInfo).toBe(fakeSlot)
      expect(portal.children).toBe(content)
    })

    it("initializes useSlotRegistrationCounter cleanly during SSR and memoizes its returned object", () => {
      const captured: SlotRegistrationCounterResult[] = []

      function SlotCounterProbe() {
        const [step, setStep] = useState(0)
        const counter = useSlotRegistrationCounter()
        captured.push(counter)
        if (step === 0) {
          setStep(1)
        }
        return <span>{counter.count}</span>
      }

      const html = renderToString(<SlotCounterProbe />)
      expect(html).toContain("0")
      expect(captured).toHaveLength(2)
      expect(captured[0]!.count).toBe(0)
      expect(captured[0]!.hasRegistered).toBe(false)
      expect(typeof captured[0]!.register).toBe("function")
      expect(captured[1]).toBe(captured[0])
    })

    it("reads provided context in useRequiredContext and throws a clear error naming componentName when missing", () => {
      const SampleContext = createContext<{ readonly label: string } | null>(
        null,
      )
      SampleContext.displayName = "SampleProvider"

      function Consumer({ providerName }: { readonly providerName?: string }) {
        const value = useRequiredContext(
          SampleContext,
          "SampleChild",
          providerName,
        )
        return <span>{value.label}</span>
      }

      const providedHtml = renderToString(
        <SampleContext value={{ label: "hello" }}>
          <Consumer />
        </SampleContext>,
      )
      expect(providedHtml).toContain("hello")

      expect(() => renderToString(<Consumer />)).toThrow(
        "SampleChild must be used within SampleProvider.",
      )
      expect(() =>
        renderToString(<Consumer providerName="CustomRoot" />),
      ).toThrow("SampleChild must be used within CustomRoot.")

      const UnnamedContext = createContext<string | null>(null)
      function UnnamedConsumer() {
        return <span>{useRequiredContext(UnnamedContext, "OrphanPart")}</span>
      }
      expect(() => renderToString(<UnnamedConsumer />)).toThrow(
        "OrphanPart must be used within its required provider.",
      )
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

  describe("observeElementIdAttribute", () => {
    it("observes id attribute mutations on an element (including same-origin iframe realms) and disconnects cleanly", () => {
      interface ObserverRecord {
        readonly target: Node
        readonly options: MutationObserverInit | undefined
        readonly trigger: () => void
        disconnected: boolean
      }
      const records: ObserverRecord[] = []

      class FakeMutationObserver {
        private readonly cb: MutationCallback
        private record: ObserverRecord | null = null

        constructor(cb: MutationCallback) {
          this.cb = cb
        }

        observe(target: Node, options?: MutationObserverInit) {
          this.record = {
            target,
            options,
            trigger: () => {
              if (this.record !== null && !this.record.disconnected) {
                this.cb([], this as unknown as MutationObserver)
              }
            },
            disconnected: false,
          }
          records.push(this.record)
        }

        disconnect() {
          if (this.record !== null) {
            this.record.disconnected = true
          }
        }

        takeRecords(): MutationRecord[] {
          return []
        }
      }

      vi.stubGlobal("MutationObserver", FakeMutationObserver)

      // Null element returns safe no-op cleanup
      const noopCleanup = observeElementIdAttribute(null, () => {})
      expect(records).toHaveLength(0)
      noopCleanup()

      // Main-realm element observation
      const element = { id: "initial-title" } as unknown as HTMLElement
      const seenIds: string[] = []
      const stop = observeElementIdAttribute(element, (nextId) => {
        seenIds.push(nextId)
      })

      expect(records).toHaveLength(1)
      expect(records[0]!.target).toBe(element)
      expect(records[0]!.options).toEqual({
        attributes: true,
        attributeFilter: ["id"],
      })

      ;(element as { id: string }).id = "state-updated-title"
      records[0]!.trigger()
      expect(seenIds).toEqual(["state-updated-title"])

      ;(element as { id: string }).id = ""
      records[0]!.trigger()
      expect(seenIds).toEqual(["state-updated-title", ""])

      // Idempotent disconnect stops further notifications
      stop()
      stop()
      expect(records[0]!.disconnected).toBe(true)
      ;(element as { id: string }).id = "after-disconnect"
      records[0]!.trigger()
      expect(seenIds).toEqual(["state-updated-title", ""])

      // Same-origin iframe realm MutationObserver preference
      const iframeRecords: ObserverRecord[] = []
      class IframeMutationObserver extends FakeMutationObserver {
        override observe(target: Node, options?: MutationObserverInit) {
          super.observe(target, options)
          iframeRecords.push(records[records.length - 1]!)
        }
      }
      const iframeEl = {
        id: "iframe-title-1",
        ownerDocument: {
          defaultView: { MutationObserver: IframeMutationObserver },
        },
      } as unknown as HTMLElement
      const iframeSeen: string[] = []
      const stopIframe = observeElementIdAttribute(iframeEl, (nextId) => {
        iframeSeen.push(nextId)
      })
      expect(iframeRecords).toHaveLength(1)
      ;(iframeEl as { id: string }).id = "iframe-title-2"
      iframeRecords[0]!.trigger()
      expect(iframeSeen).toEqual(["iframe-title-2"])
      stopIframe()
      expect(iframeRecords[0]!.disconnected).toBe(true)
    })
  })

  describe("scheduleDoubleAnimationFrame", () => {
    it("runs after two animation frames by default, stops after frame 1 when shouldStopAfterFirstFrame returns true, and cancels cleanly", () => {
      const queued = new Map<number, FrameRequestCallback>()
      let nextId = 1
      const rafSpy = vi.fn((cb: FrameRequestCallback) => {
        const id = nextId++
        queued.set(id, cb)
        return id
      })
      const cafSpy = vi.fn((id: number) => {
        queued.delete(id)
      })
      vi.stubGlobal("requestAnimationFrame", rafSpy)
      vi.stubGlobal("cancelAnimationFrame", cafSpy)

      const flushNext = () => {
        const entry = [...queued.entries()][0]
        if (!entry) return
        queued.delete(entry[0])
        entry[1](16)
      }

      // 1. Default 2-frame schedule
      const cbTwo = vi.fn()
      scheduleDoubleAnimationFrame(cbTwo)
      expect(rafSpy).toHaveBeenCalledTimes(1)
      flushNext()
      expect(cbTwo).not.toHaveBeenCalled()
      expect(rafSpy).toHaveBeenCalledTimes(2)
      flushNext()
      expect(cbTwo).toHaveBeenCalledTimes(1)

      // 2. Early stop after frame 1 when predicate returns true
      const cbOne = vi.fn()
      scheduleDoubleAnimationFrame(cbOne, () => true)
      flushNext()
      expect(cbOne).toHaveBeenCalledTimes(1)
      expect(queued.size).toBe(0)

      // 3. Cancel during frame 1 prevents frame 2 and callback (even if stale callback runs)
      const cbCancel1 = vi.fn()
      const cancel1 = scheduleDoubleAnimationFrame(cbCancel1)
      const staleFrame1 = [...queued.values()][0]!
      const id1 = [...queued.keys()][0]!
      cancel1()
      expect(cafSpy).toHaveBeenCalledWith(id1)
      staleFrame1(32)
      expect(cbCancel1).not.toHaveBeenCalled()
      expect(queued.size).toBe(0)

      // 4. Cancel during frame 2 cancels second frame and suppresses callback
      const cbCancel2 = vi.fn()
      const cancel2 = scheduleDoubleAnimationFrame(cbCancel2, () => false)
      flushNext()
      const id2 = [...queued.keys()][0]!
      cancel2()
      expect(cafSpy).toHaveBeenCalledWith(id2)
      expect(cbCancel2).not.toHaveBeenCalled()
    })

    it("falls back to queueMicrotask when requestAnimationFrame is unavailable and honors cancellation", async () => {
      vi.stubGlobal("requestAnimationFrame", undefined)
      const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout")
      try {
        const executed = vi.fn()
        const cancelled = vi.fn()
        scheduleDoubleAnimationFrame(executed)
        const cancel = scheduleDoubleAnimationFrame(cancelled)
        cancel()

        expect(executed).not.toHaveBeenCalled()
        expect(setTimeoutSpy).not.toHaveBeenCalled()
        await Promise.resolve()
        expect(executed).toHaveBeenCalledTimes(1)
        expect(cancelled).not.toHaveBeenCalled()
      } finally {
        setTimeoutSpy.mockRestore()
      }
    })
  })
})
