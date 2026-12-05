import { useEffect, type Ref } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import {
  getRenderElementId,
  mergeRefs,
  useIsomorphicLayoutEffect,
  useMergedRefs,
  useSyncedRenderElementId,
  useTitleRegistry,
  type SyncedRenderElementIdResult,
  type TitleRegistryResult,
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

    it("initializes useTitleRegistry cleanly during SSR", () => {
      let captured: TitleRegistryResult | null = null

      function RegistryProbe() {
        captured = useTitleRegistry()
        return <span>{String(captured.hasMountedTitle)}</span>
      }

      const html = renderToString(<RegistryProbe />)
      expect(html).toContain("false")
      expect(captured!.titleIds).toEqual([])
      expect(captured!.titleId).toBeNull()
      expect(captured!.hasMountedTitle).toBe(false)
      expect(typeof captured!.registerTitle).toBe("function")
    })
  })
})
