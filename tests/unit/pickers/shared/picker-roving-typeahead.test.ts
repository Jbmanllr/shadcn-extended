import { describe, expect, it, vi } from "vitest"

import {
  handleRovingKeyDown,
  type HandleRovingKeyDownOptions,
  type RovingItemElementLike,
  type RovingKeyboardEventLike,
} from "@/lib/picker-roving-navigation"
import type { TypeaheadMatcher } from "@/lib/roving-core"

function makeItem(
  id: string,
  label: string,
): RovingItemElementLike & {
  readonly focusSpy: ReturnType<typeof vi.fn>
} {
  const focusSpy = vi.fn()
  return {
    id,
    textContent: label,
    getAttribute(name: string) {
      if (name === "data-select-label") {
        return label
      }
      return null
    },
    focus: focusSpy,
    focusSpy,
  }
}

function makeContainer(
  items: readonly RovingItemElementLike[],
): NonNullable<HandleRovingKeyDownOptions["container"]> {
  return {
    querySelectorAll() {
      return items
    },
  }
}

function makeKeyEvent(key: string): RovingKeyboardEventLike & {
  readonly preventDefaultSpy: ReturnType<typeof vi.fn>
} {
  const preventDefaultSpy = vi.fn()
  return {
    key,
    preventDefault: preventDefaultSpy,
    preventDefaultSpy,
  }
}

describe("handleRovingKeyDown Unicode typeahead key gate (astra:F33)", () => {
  it("forwards single printable non-BMP Unicode keys and single grapheme clusters to typeahead matcher while rejecting named keys, controls, and lone surrogates", () => {
    const items = [
      makeItem("opt-a", "Apple"),
      makeItem("opt-emoji", "😀 Grinning"),
      makeItem("opt-cjk", "𠀀 ExtB"),
      makeItem("opt-accent", "e\u0301clair"),
    ]
    const container = makeContainer(items)

    const matchSpy = vi.fn<TypeaheadMatcher["match"]>((key, labels) => {
      const idx = labels.findIndex((label) => label.startsWith(key))
      return {
        matchedIndex: idx,
        consumed: true,
        query: key,
      }
    })
    const matcher: TypeaheadMatcher = {
      collator: new Intl.Collator("en"),
      match: matchSpy,
      isActive: () => false,
      getBuffer: () => "",
      reset: () => {},
    }

    // Non-BMP surrogate-pair emoji (UTF-16 length 2, 1 code point)
    const emojiEvent = makeKeyEvent("😀")
    const emojiResult = handleRovingKeyDown(emojiEvent, {
      mode: "linear",
      container,
      getActiveElement: () => items[0]!,
      typeahead: matcher,
    })
    expect(emojiResult).toEqual({
      handled: true,
      kind: "typeahead",
      item: items[1],
      index: 1,
    })
    expect(emojiEvent.preventDefaultSpy).toHaveBeenCalledTimes(1)
    expect(items[1]!.focusSpy).toHaveBeenCalledTimes(1)

    // Non-BMP CJK Extension B character (UTF-16 length 2, 1 code point)
    const cjkEvent = makeKeyEvent("𠀀")
    const cjkResult = handleRovingKeyDown(cjkEvent, {
      mode: "linear",
      container,
      getActiveElement: () => items[0]!,
      typeahead: matcher,
    })
    expect(cjkResult).toEqual({
      handled: true,
      kind: "typeahead",
      item: items[2],
      index: 2,
    })
    expect(cjkEvent.preventDefaultSpy).toHaveBeenCalledTimes(1)

    // Single NFD grapheme cluster ("e" + combining acute accent)
    const graphemeEvent = makeKeyEvent("e\u0301")
    const graphemeResult = handleRovingKeyDown(graphemeEvent, {
      mode: "linear",
      container,
      getActiveElement: () => items[0]!,
      typeahead: matcher,
    })
    expect(graphemeResult).toEqual({
      handled: true,
      kind: "typeahead",
      item: items[3],
      index: 3,
    })

    // Named keys, control characters, lone surrogates, and multi-grapheme strings must be ignored
    matchSpy.mockClear()
    for (const rejectedKey of [
      "",
      "Escape",
      "Tab",
      "Shift",
      "F1",
      "Dead",
      "Unidentified",
      "\x00",
      "\x1b",
      "\x7f",
      "\u0085",
      "\uD800",
      "\u0600\uD800",
      "ab",
      "😀😀",
    ]) {
      const ev = makeKeyEvent(rejectedKey)
      const res = handleRovingKeyDown(ev, {
        mode: "linear",
        container,
        getActiveElement: () => items[0]!,
        typeahead: matcher,
      })
      expect(
        res.handled,
        `expected ${JSON.stringify(rejectedKey)} ignored`,
      ).toBe(false)
      expect(ev.preventDefaultSpy).not.toHaveBeenCalled()
    }
    expect(matchSpy).not.toHaveBeenCalled()
  })
})
