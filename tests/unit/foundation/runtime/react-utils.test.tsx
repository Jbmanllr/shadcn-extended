import { createContext, useEffect, type Ref } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import {
  mergeRefs,
  RetainedBranch,
  scheduleDoubleAnimationFrame,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useRequiredContext,
  useRetainedSession,
  useSessionProps,
  useValueWhileOpen,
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

    it("returns the initial value from useValueWhileOpen and null from useRetainedSession during Node SSR", () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
      const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
      let openValue: string | undefined
      let closedValue: string | undefined
      let outsideRetained: { readonly label: string } | null | undefined
      let insideRetained: { readonly label: string } | null | undefined

      function SessionSsrProbe() {
        openValue = useValueWhileOpen(true, "staged", false)
        closedValue = useValueWhileOpen(false, "immediate")
        const { sessionSource } = useSessionProps({ label: "live" })
        outsideRetained = useRetainedSession(sessionSource)
        return (
          <RetainedBranch value={true}>
            <RetainedSsrChild source={sessionSource} />
          </RetainedBranch>
        )
      }

      function RetainedSsrChild({
        source,
      }: {
        readonly source: ReturnType<
          typeof useSessionProps<{ readonly label: string }>
        >["sessionSource"]
      }) {
        insideRetained = useRetainedSession(source)
        return <span>{insideRetained?.label ?? "ssr-null"}</span>
      }

      try {
        const html = renderToString(<SessionSsrProbe />)
        expect(html).toContain("ssr-null")
        expect(openValue).toBe("staged")
        expect(closedValue).toBe("immediate")
        expect(outsideRetained).toBeNull()
        expect(insideRetained).toBeNull()
        expect(warnSpy).not.toHaveBeenCalled()
        expect(errorSpy).not.toHaveBeenCalled()
      } finally {
        warnSpy.mockRestore()
        errorSpy.mockRestore()
      }
    })
  })

  describe("useRequiredContext", () => {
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
