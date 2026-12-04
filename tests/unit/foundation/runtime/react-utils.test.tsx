import { useEffect, type Ref } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  mergeRefs,
  useIsomorphicLayoutEffect,
  useMergedRefs,
} from "@/lib/react-utils"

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
  })
})
