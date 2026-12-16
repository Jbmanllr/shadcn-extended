import fs from "node:fs"
import path from "node:path"
import { runInNewContext } from "node:vm"
import { build } from "vite"
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest"

import type { EdgeDirection as ConfigEdgeDirection } from "@/lib/responsive-config"
import {
  drawerSwipeDirectionToEdge,
  edgeToDrawerSwipeDirection,
  isDevEnvironment,
  isEdgeDirection,
  NOOP,
  subscribeNoop,
  warnDevOnce,
  type EdgeDirection,
} from "@/lib/runtime-primitives"

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe("runtime-primitives", () => {
  describe("isEdgeDirection and Drawer edge mapping", () => {
    it("narrows valid EdgeDirection literals and rejects non-edge values", () => {
      expectTypeOf<EdgeDirection>().toEqualTypeOf<ConfigEdgeDirection>()
      const valid: readonly EdgeDirection[] = ["bottom", "top", "left", "right"]
      for (const edge of valid) {
        expect(isEdgeDirection(edge)).toBe(true)
      }

      for (const invalid of [
        "",
        "center",
        "up",
        "down",
        "BOTTOM",
        "constructor",
        "__proto__",
        null,
        undefined,
        42,
        {},
      ]) {
        expect(isEdgeDirection(invalid)).toBe(false)
      }
    })

    it("infers the anchor edge from the stock Drawer direction", () => {
      expect(drawerSwipeDirectionToEdge("up")).toBe("top")
      expect(drawerSwipeDirectionToEdge("down")).toBe("bottom")
      expect(drawerSwipeDirectionToEdge("left")).toBe("left")
      expect(drawerSwipeDirectionToEdge("right")).toBe("right")
      expect(drawerSwipeDirectionToEdge(undefined)).toBe("bottom")
    })

    it("maps EdgeDirection values to Drawer swipe directions with a down fallback", () => {
      expect(edgeToDrawerSwipeDirection("bottom")).toBe("down")
      expect(edgeToDrawerSwipeDirection("top")).toBe("up")
      expect(edgeToDrawerSwipeDirection("left")).toBe("left")
      expect(edgeToDrawerSwipeDirection("right")).toBe("right")
      expect(edgeToDrawerSwipeDirection(undefined)).toBe("down")
      expect(
        edgeToDrawerSwipeDirection("center" as unknown as EdgeDirection),
      ).toBe("down")
      expect(
        edgeToDrawerSwipeDirection("__proto__" as unknown as EdgeDirection),
      ).toBe("down")
    })
  })

  describe("NOOP and subscribeNoop", () => {
    it("provides stable no-op function and unsubscribe factory compatible with useSyncExternalStore", () => {
      expect(NOOP()).toBeUndefined()
      const unsubA = subscribeNoop()
      const unsubB = subscribeNoop()
      expect(unsubA).toBe(NOOP)
      expect(unsubB).toBe(NOOP)
      expect(unsubA()).toBeUndefined()
    })
  })

  describe("isDevEnvironment and warnDevOnce", () => {
    it("reflects NODE_ENV and suppresses warnings in production", () => {
      expect(isDevEnvironment()).toBe(true)

      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
      const cache = new Set<string>()

      warnDevOnce(cache, "key-a", "First warning")
      warnDevOnce(cache, "key-a", "Duplicate warning")
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(warnSpy).toHaveBeenCalledWith("First warning")

      vi.stubEnv("NODE_ENV", "production")
      expect(isDevEnvironment()).toBe(false)
      warnDevOnce(cache, "key-b", "Should not warn in prod")
      expect(warnSpy).toHaveBeenCalledTimes(1)
      expect(cache.has("key-b")).toBe(false)
    })

    it.each([
      ["development", true],
      ["production", false],
      [undefined, false],
    ] as const)(
      "runs without a process polyfill with NODE_ENV substitution %s",
      async (mode, expected) => {
        const result = await build({
          configFile: false,
          logLevel: "silent",
          define: {
            "process.env.NODE_ENV":
              mode === undefined
                ? "process.env.NODE_ENV"
                : JSON.stringify(mode),
          },
          build: {
            write: false,
            lib: {
              entry: "registry/core/lib/runtime/runtime-primitives.ts",
              name: "runtime",
              formats: ["iife"],
            },
          },
        })
        const output = Array.isArray(result) ? result[0] : result
        if (!output || !("output" in output))
          throw new Error("Missing browser build")
        const entry = output.output.find(
          (chunk) => chunk.type === "chunk" && chunk.isEntry,
        )
        if (entry?.type !== "chunk") throw new Error("Missing runtime entry")
        const warn = vi.fn()
        const dev: unknown = runInNewContext(
          `${entry.code}
        runtime.warnDevOnce(new Set(), "key", "Notice")
        runtime.isDevEnvironment()`,
          { console: { warn } },
        )
        expect(dev).toBe(expected)
        expect(warn.mock.calls).toEqual(expected ? [["Notice"]] : [])
      },
    )

    it("evicts oldest cache entries once maxEntries is reached", () => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
      const cache = new Set<string>()

      warnDevOnce(cache, "k1", "m1", 2)
      warnDevOnce(cache, "k2", "m2", 2)
      expect(cache.size).toBe(2)

      warnDevOnce(cache, "k3", "m3", 2)
      expect(cache.size).toBe(2)
      expect(cache.has("k1")).toBe(false)
      expect(cache.has("k2")).toBe(true)
      expect(cache.has("k3")).toBe(true)

      warnDevOnce(cache, "k1", "m1-again", 2)
      expect(warnSpy).toHaveBeenCalledTimes(4)
    })
  })

  describe("RSC-safe pure module contract", () => {
    it("contains no 'use client' directive and zero React imports", () => {
      const source = fs.readFileSync(
        path.resolve("registry/core/lib/runtime/runtime-primitives.ts"),
        "utf8",
      )
      expect(source).not.toMatch(/^\s*["']use client["']/m)
      expect(source).not.toMatch(/from\s+["']react(?:-dom)?["']/)
    })
  })
})
