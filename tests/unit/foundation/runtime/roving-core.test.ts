import fs from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"

import {
  createActiveOptionStore,
  createTextTypeaheadMatcher,
  findCyclicalCollatorMatch,
  getTypeaheadCollator,
  isPrintableTypeaheadKey,
  resolveLinearRovingIndex,
  startsWithCollator,
  type ActiveOptionStore,
} from "@/lib/roving-core"

describe("roving-core", () => {
  describe("createActiveOptionStore", () => {
    it("tracks activeId with idempotent notifications and safe unsubscribe during notify", () => {
      const store: ActiveOptionStore = createActiveOptionStore("opt-0")
      expect(store.getActiveId()).toBe("opt-0")

      const calls: string[] = []
      let unsubB: (() => void) | null = null
      const unsubA = store.subscribe(() => {
        calls.push("A")
        unsubB?.()
      })
      unsubB = store.subscribe(() => {
        calls.push("B")
      })

      // Idempotent set does not notify
      store.setActiveId("opt-0")
      expect(calls).toEqual([])

      // Unsubscribing B from A prevents B from firing on the same tick
      store.setActiveId("opt-1")
      expect(store.getActiveId()).toBe("opt-1")
      expect(calls).toEqual(["A"])

      unsubA()
      store.setActiveId(null)
      expect(store.getActiveId()).toBeNull()
      expect(calls).toEqual(["A"])
    })

    it("coalesces multiple requestSync calls into one microtask and cancels pending sync on bindSync(null)", async () => {
      const store = createActiveOptionStore()
      const syncA = vi.fn()

      // requestSync before bindSync is a safe no-op
      store.requestSync()
      await Promise.resolve()
      expect(syncA).not.toHaveBeenCalled()

      store.bindSync(syncA)
      store.requestSync()
      store.requestSync()
      store.requestSync()
      expect(syncA).not.toHaveBeenCalled()

      await Promise.resolve()
      expect(syncA).toHaveBeenCalledTimes(1)

      // Unbinding cancels an already-queued microtask (StrictMode-safe)
      store.requestSync()
      store.bindSync(null)
      await Promise.resolve()
      expect(syncA).toHaveBeenCalledTimes(1)

      // Re-binding schedules cleanly again
      const syncB = vi.fn()
      store.bindSync(syncB)
      store.requestSync()
      await Promise.resolve()
      expect(syncB).toHaveBeenCalledTimes(1)
    })

    it("does not let a stale unmounted sync microtask clear syncScheduled for a rebound sync", async () => {
      const store = createActiveOptionStore()
      const syncA = vi.fn()
      const syncB = vi.fn()

      store.bindSync(syncA)
      store.requestSync()
      queueMicrotask(() => {
        store.requestSync()
      })
      store.bindSync(null)
      store.bindSync(syncB)
      store.requestSync()

      await new Promise<void>((resolve) => {
        setTimeout(resolve, 0)
      })

      expect(syncA).toHaveBeenCalledTimes(0)
      expect(syncB).toHaveBeenCalledTimes(1)
    })
  })

  describe("resolveLinearRovingIndex", () => {
    it("resolves vertical arrow, Home, End, PageUp, and PageDown with clamping and loop", () => {
      expect(resolveLinearRovingIndex("ArrowDown", 0, 5)).toBe(1)
      expect(resolveLinearRovingIndex("ArrowDown", 4, 5)).toBe(4)
      expect(resolveLinearRovingIndex("ArrowUp", 0, 5)).toBe(0)
      expect(resolveLinearRovingIndex("ArrowDown", -1, 5)).toBe(0)
      expect(resolveLinearRovingIndex("ArrowUp", -1, 5)).toBe(4)
      expect(resolveLinearRovingIndex("ArrowDown", 4, 5, { loop: true })).toBe(
        0,
      )
      expect(resolveLinearRovingIndex("ArrowUp", 0, 5, { loop: true })).toBe(4)
      expect(resolveLinearRovingIndex("Home", 3, 5)).toBe(0)
      expect(resolveLinearRovingIndex("End", 1, 5)).toBe(4)
      expect(resolveLinearRovingIndex("PageDown", 2, 25)).toBe(12)
      expect(resolveLinearRovingIndex("PageUp", 7, 25, { pageStep: 5 })).toBe(2)

      // Vertical roving ignores ArrowLeft / ArrowRight and non-navigation keys
      expect(resolveLinearRovingIndex("ArrowLeft", 2, 5)).toBeNull()
      expect(resolveLinearRovingIndex("ArrowRight", 2, 5)).toBeNull()
      expect(resolveLinearRovingIndex("Enter", 2, 5)).toBeNull()
      expect(resolveLinearRovingIndex("ArrowDown", 0, 0)).toBeNull()
    })
  })

  describe("createTextTypeaheadMatcher and Intl.Collator helpers", () => {
    it("caches Intl.Collator per locale, safely falls back on malformed locales, and normalizes NFC/NFD accents", () => {
      const collatorSpy = vi.spyOn(Intl, "Collator")
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})
      try {
        const locale = "fr-FR"
        const matcherA = createTextTypeaheadMatcher({ locale })
        const matcherB = createTextTypeaheadMatcher({ locale })
        expect(matcherA.collator).toBe(matcherB.collator)
        expect(collatorSpy).toHaveBeenCalledTimes(1)

        // Malformed locale falls back without throwing RangeError
        const badCollator = getTypeaheadCollator("en_INVALID_TAG")
        expect(badCollator.compare("abc", "ABC")).toBe(0)
        expect(getTypeaheadCollator("en_INVALID_TAG")).toBe(badCollator)

        expect(startsWithCollator("Cafe\u0301 Noir", "cafe")).toBe(true)
        expect(startsWithCollator("Café Noir", "cafe\u0301")).toBe(true)
        expect(startsWithCollator("Éclair", "e")).toBe(true)
        expect(startsWithCollator("Apple", "Apricot")).toBe(false)
        expect(
          findCyclicalCollatorMatch(
            ["Apple", "Éclair", "Elderberry"],
            "e",
            2,
            matcherA.collator,
          ),
        ).toBe(2)
      } finally {
        collatorSpy.mockRestore()
        warnSpy.mockRestore()
      }
    })

    it("supports zero-timer timestamp expiry, repeated-character cycling, and mid-query Space", () => {
      let now = 1_000
      const matcher = createTextTypeaheadMatcher({
        timeoutMs: 500,
        now: () => now,
      })

      const labels = ["Apple", "Banana", "Blueberry", "New York"]

      // Repeated-character cycling
      expect(matcher.match("b", labels, -1)).toEqual({
        matchedIndex: 1,
        consumed: true,
        query: "b",
      })
      now += 200
      expect(matcher.match("b", labels, 1)).toEqual({
        matchedIndex: 2,
        consumed: true,
        query: "b",
      })
      now += 200
      expect(matcher.match("b", labels, 2)).toEqual({
        matchedIndex: 1,
        consumed: true,
        query: "b",
      })

      // Buffer expires cleanly after timeout without timers
      now += 500
      expect(matcher.getBuffer()).toBe("")

      // Leading Space is not consumed
      expect(matcher.match(" ", labels, 0)).toEqual({
        matchedIndex: -1,
        consumed: false,
        query: "",
      })

      // Mid-query Space keeps buffer alive when matching ("New York")
      expect(matcher.match("n", labels, 0).matchedIndex).toBe(3)
      now += 80
      expect(matcher.match("e", labels, 3).matchedIndex).toBe(3)
      now += 80
      expect(matcher.match("w", labels, 3).matchedIndex).toBe(3)
      now += 80
      expect(matcher.match(" ", labels, 3)).toEqual({
        matchedIndex: 3,
        consumed: true,
        query: "new ",
      })
      now += 80
      expect(matcher.match("y", labels, 3)).toEqual({
        matchedIndex: 3,
        consumed: true,
        query: "new y",
      })

      // Mid-query Space with no match resets buffer and returns unconsumed
      matcher.reset()
      expect(matcher.match("a", labels, 0).matchedIndex).toBe(0)
      now += 80
      expect(matcher.match(" ", labels, 0)).toEqual({
        matchedIndex: -1,
        consumed: false,
        query: "",
      })
      expect(matcher.getBuffer()).toBe("")

      // Non-single-char keys and empty label lists are unconsumed
      expect(matcher.match("ArrowDown", labels, 0).consumed).toBe(false)
      expect(matcher.match("a", [], 0).consumed).toBe(false)
    })

    it("reports active buffer window via isActive without mutating state", () => {
      let now = 2_000
      const matcher = createTextTypeaheadMatcher({
        timeoutMs: 500,
        now: () => now,
      })
      const labels = ["Save", "Save As", "Share"]

      expect(matcher.isActive()).toBe(false)

      matcher.match("s", labels, 0)
      expect(matcher.isActive()).toBe(true)
      expect(matcher.isActive(2_499)).toBe(true)
      // At exact timeoutMs boundary, matches readActiveBuffer expiry (>= timeoutMs)
      expect(matcher.isActive(2_500)).toBe(false)
      // Explicit future timestamp probe does not clear active buffer
      expect(matcher.isActive()).toBe(true)
      expect(matcher.getBuffer()).toBe("s")

      now = 2_499
      expect(matcher.isActive()).toBe(true)
      now = 2_500
      expect(matcher.isActive()).toBe(false)

      // Reset immediately clears activity
      matcher.match("s", labels, 0)
      expect(matcher.isActive()).toBe(true)
      matcher.reset()
      expect(matcher.isActive()).toBe(false)
    })

    it("handles non-BMP Unicode keys, repeated non-BMP cycling, control-char rejection, and collator length expansions like Straße/Strasse", () => {
      // Printable key validation across BMP, non-BMP surrogate pairs, graphemes, named keys, control chars, and lone surrogates
      expect(isPrintableTypeaheadKey("a")).toBe(true)
      expect(isPrintableTypeaheadKey(" ")).toBe(true)
      expect(isPrintableTypeaheadKey("ß")).toBe(true)
      expect(isPrintableTypeaheadKey("𠮷")).toBe(true)
      expect(isPrintableTypeaheadKey("🚀")).toBe(true)
      expect(isPrintableTypeaheadKey("e\u0301")).toBe(true)
      expect(isPrintableTypeaheadKey("👍🏽")).toBe(true)

      expect(isPrintableTypeaheadKey("")).toBe(false)
      expect(isPrintableTypeaheadKey("ArrowDown")).toBe(false)
      expect(isPrintableTypeaheadKey("Enter")).toBe(false)
      expect(isPrintableTypeaheadKey("Dead")).toBe(false)
      expect(isPrintableTypeaheadKey("ab")).toBe(false)
      expect(isPrintableTypeaheadKey("𠮷a")).toBe(false)
      expect(isPrintableTypeaheadKey("\n")).toBe(false)
      expect(isPrintableTypeaheadKey("\r\n")).toBe(false)
      expect(isPrintableTypeaheadKey("\t")).toBe(false)
      expect(isPrintableTypeaheadKey("\x00")).toBe(false)
      expect(isPrintableTypeaheadKey("\x7f")).toBe(false)
      expect(isPrintableTypeaheadKey("\u0085")).toBe(false)
      expect(isPrintableTypeaheadKey("\uD800")).toBe(false)
      expect(isPrintableTypeaheadKey("\uDC00")).toBe(false)

      // Collator expansions where UTF-16 lengths differ between label and query
      const deCollator = getTypeaheadCollator("de-DE")
      expect(startsWithCollator("Straße", "Strasse", deCollator)).toBe(true)
      expect(startsWithCollator("Strasse 10", "Straße", deCollator)).toBe(true)
      expect(startsWithCollator("Straße", "Strass", deCollator)).toBe(true)
      expect(startsWithCollator("Äpfel", "Aepfel", deCollator)).toBe(true)
      expect(startsWithCollator("Straße", "Strassen", deCollator)).toBe(false)

      // Surrogate pairs & grapheme boundaries
      expect(startsWithCollator("𠮷野家", "𠮷")).toBe(true)
      expect(startsWithCollator("🚀 Launch", "🚀")).toBe(true)
      expect(startsWithCollator("🚀 Launch", "r")).toBe(false)
      expect(startsWithCollator("👨 Dad", "👨")).toBe(true)
      expect(startsWithCollator("👨‍👩‍👧 Family", "👨")).toBe(false)

      // End-to-end matcher with non-BMP repeated-character cycling and de-DE expansion
      let now = 3_000
      const matcher = createTextTypeaheadMatcher({
        locale: "de-DE",
        timeoutMs: 500,
        now: () => now,
      })
      const labels = ["𠮷 Alpha", "𠮷 Beta", "Straße", "🚀 Launch"]

      expect(matcher.match("𠮷", labels, -1)).toEqual({
        matchedIndex: 0,
        consumed: true,
        query: "𠮷",
      })
      now += 100
      expect(matcher.match("𠮷", labels, 0)).toEqual({
        matchedIndex: 1,
        consumed: true,
        query: "𠮷",
      })
      now += 100
      expect(matcher.match("𠮷", labels, 1)).toEqual({
        matchedIndex: 0,
        consumed: true,
        query: "𠮷",
      })

      // Control characters are rejected cleanly without mutating buffer
      expect(matcher.match("\n", labels, 0).consumed).toBe(false)
      expect(matcher.match("\t", labels, 0).consumed).toBe(false)

      // Typing "strasse" matches "Straße"
      matcher.reset()
      let lastIndex = 0
      for (const ch of "strasse") {
        const res = matcher.match(ch, labels, lastIndex)
        expect(res.consumed).toBe(true)
        lastIndex = res.matchedIndex
        now += 50
      }
      expect(lastIndex).toBe(2)
    })
  })

  describe("RSC-safe pure module contract", () => {
    it("contains no 'use client' directive and zero React imports", () => {
      const source = fs.readFileSync(
        path.resolve("registry/core/lib/runtime/roving-core.ts"),
        "utf8",
      )
      expect(source).not.toMatch(/^\s*["']use client["']/m)
      expect(source).not.toMatch(/from\s+["']react(?:-dom)?["']/)
    })
  })
})
