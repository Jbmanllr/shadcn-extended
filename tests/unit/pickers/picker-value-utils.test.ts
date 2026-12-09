import { describe, expect, it, vi } from "vitest"

import {
  createBlockedTriggerHandlers,
  flattenLabeledItems,
  hasLabelProp,
  hasValueProp,
  isLabeledItemGroup,
  isPickerOpenTriggerKey,
  isReadonlyArray,
  serializeCommittedPickerValues,
  serializePickerValue,
  stringifyPickerValue,
} from "@/lib/picker-value-utils"

describe("picker-value-utils", () => {
  it("narrows readonly arrays via isReadonlyArray", () => {
    expect(isReadonlyArray(["a", "b"])).toBe(true)
    expect(isReadonlyArray(Object.freeze([1]))).toBe(true)
    expect(isReadonlyArray("abc")).toBe(false)
    expect(isReadonlyArray({ length: 1 })).toBe(false)
    expect(isReadonlyArray(null)).toBe(false)
  })

  it("narrows objects with non-nullish label and own/inherited value props", () => {
    expect(hasLabelProp({ label: "France" })).toBe(true)
    expect(hasLabelProp({ label: "" })).toBe(true)
    expect(hasLabelProp({ label: 0 })).toBe(true)
    expect(hasLabelProp({ label: null })).toBe(false)
    expect(hasLabelProp({ label: undefined })).toBe(false)
    expect(hasLabelProp("France")).toBe(false)
    expect(hasLabelProp(null)).toBe(false)

    expect(hasValueProp({ value: "fr" })).toBe(true)
    expect(hasValueProp({ value: null })).toBe(true)
    expect(hasValueProp({ value: undefined })).toBe(true)
    expect(hasValueProp({})).toBe(false)
    expect(hasValueProp(null)).toBe(false)
  })

  it("narrows group objects with array items via isLabeledItemGroup", () => {
    expect(isLabeledItemGroup({ items: [] })).toBe(true)
    expect(isLabeledItemGroup({ label: "G1", items: ["a", "b"] })).toBe(true)
    expect(isLabeledItemGroup({ value: "grp", items: [1] })).toBe(true)
    expect(isLabeledItemGroup({ items: "not-an-array" })).toBe(false)
    expect(isLabeledItemGroup({ items: null })).toBe(false)
    expect(isLabeledItemGroup({})).toBe(false)
    expect(isLabeledItemGroup(["a"])).toBe(false)
    expect(isLabeledItemGroup(null)).toBe(false)
    expect(isLabeledItemGroup("group")).toBe(false)
  })

  it("flattens bare, grouped, and mixed item arrays without dropping entries", () => {
    const groups = [
      { label: "G1", items: ["a", "b"] },
      { label: "G2", items: ["c"] },
    ]
    expect(flattenLabeledItems(["a", "b"])).toEqual(["a", "b"])
    expect(flattenLabeledItems(groups)).toEqual(["a", "b", "c"])
    expect(flattenLabeledItems(["a", { items: ["b", "c"] }, "d"])).toEqual([
      "a",
      "b",
      "c",
      "d",
    ])
    expect(flattenLabeledItems([{ items: ["a"] }, "b"])).toEqual(["a", "b"])
  })

  it("serializes nullish, string, JSON-safe, and circular values deterministically", () => {
    expect(serializePickerValue(null)).toBe("")
    expect(serializePickerValue(undefined)).toBe("")
    expect(serializePickerValue("eu-west")).toBe("eu-west")
    expect(serializePickerValue(42)).toBe("42")
    expect(serializePickerValue(false)).toBe("false")
    expect(serializePickerValue({ id: 7 })).toBe('{"id":7}')

    const circular: Record<string, unknown> = {}
    circular.self = circular
    expect(serializePickerValue(circular)).toBe("[object Object]")
  })

  it("stringifies picker values via itemToStringValue, { value, label } extraction, or fallback serialization", () => {
    expect(stringifyPickerValue(null)).toBe("")
    expect(stringifyPickerValue(undefined)).toBe("")
    expect(stringifyPickerValue("us-east")).toBe("us-east")
    expect(stringifyPickerValue({ value: "fr", label: "France" })).toBe("fr")
    expect(
      stringifyPickerValue({ value: { code: "DE" }, label: "Germany" }),
    ).toBe('{"code":"DE"}')
    expect(stringifyPickerValue({ value: "raw-only" })).toBe(
      '{"value":"raw-only"}',
    )
    expect(
      stringifyPickerValue({ id: "x", name: "Item X" }, (item) => item.id),
    ).toBe("x")
    expect(stringifyPickerValue(null, () => "should-not-run")).toBe("")
  })

  it("serializes single and multiple committed picker values for form proxies", () => {
    expect(serializeCommittedPickerValues(null, false)).toEqual([""])
    expect(serializeCommittedPickerValues("fr", false)).toEqual(["fr"])
    expect(
      serializeCommittedPickerValues({ value: "de", label: "Germany" }, false),
    ).toEqual(["de"])
    expect(serializeCommittedPickerValues([], true)).toEqual([])
    expect(serializeCommittedPickerValues(null, true)).toEqual([])
    expect(
      serializeCommittedPickerValues(
        [{ id: "a" }, { id: "b" }],
        true,
        (item) => item.id,
      ),
    ).toEqual(["a", "b"])
  })

  it("recognizes WAI-ARIA open trigger keys and blocks click/open-key events when blocked", () => {
    expect(isPickerOpenTriggerKey("ArrowDown")).toBe(true)
    expect(isPickerOpenTriggerKey("ArrowUp")).toBe(true)
    expect(isPickerOpenTriggerKey("Enter")).toBe(true)
    expect(isPickerOpenTriggerKey(" ")).toBe(true)
    expect(isPickerOpenTriggerKey("Tab")).toBe(false)
    expect(isPickerOpenTriggerKey("Escape")).toBe(false)

    const userClick = vi.fn()
    const userKeyDown = vi.fn()
    const blocked = createBlockedTriggerHandlers(true, userClick, userKeyDown)

    const clickPrevent = vi.fn()
    blocked.onClick({ preventDefault: clickPrevent })
    expect(userClick).toHaveBeenCalledTimes(1)
    expect(clickPrevent).toHaveBeenCalledTimes(1)

    const arrowPrevent = vi.fn()
    blocked.onKeyDown({ key: "ArrowDown", preventDefault: arrowPrevent })
    expect(userKeyDown).toHaveBeenCalledTimes(1)
    expect(arrowPrevent).toHaveBeenCalledTimes(1)

    const tabPrevent = vi.fn()
    blocked.onKeyDown({ key: "Tab", preventDefault: tabPrevent })
    expect(tabPrevent).not.toHaveBeenCalled()

    const unblocked = createBlockedTriggerHandlers(false)
    const openClickPrevent = vi.fn()
    const openKeyPrevent = vi.fn()
    unblocked.onClick({ preventDefault: openClickPrevent })
    unblocked.onKeyDown({ key: "Enter", preventDefault: openKeyPrevent })
    expect(openClickPrevent).not.toHaveBeenCalled()
    expect(openKeyPrevent).not.toHaveBeenCalled()
  })

  it("matches Base UI stringifyAsValue parity for labeled objects with null or undefined label without changing hasLabelProp (astra:F15)", () => {
    expect(hasLabelProp({ value: "red", label: null })).toBe(false)
    expect(hasLabelProp({ value: "red", label: undefined })).toBe(false)

    expect(stringifyPickerValue({ value: "red", label: null })).toBe("red")
    expect(stringifyPickerValue({ value: "red", label: undefined })).toBe("red")
    expect(stringifyPickerValue({ value: 42, label: null })).toBe("42")
    expect(stringifyPickerValue({ value: null, label: null })).toBe("")

    expect(
      serializeCommittedPickerValues({ value: "red", label: null }, false),
    ).toEqual(["red"])
    expect(
      serializeCommittedPickerValues(
        [
          { value: "red", label: null },
          { value: "blue", label: undefined },
        ],
        true,
      ),
    ).toEqual(["red", "blue"])
  })

  it("never returns undefined from serializePickerValue or stringifyPickerValue for symbols, functions, or toJSON() -> undefined (astra:F16)", () => {
    const sym = Symbol("red")
    const toJsonUndefined = { toJSON: () => undefined }
    const fn = function namedFn() {}

    expect(serializePickerValue(sym)).toBe("Symbol(red)")
    expect(serializePickerValue(toJsonUndefined)).toBe("[object Object]")
    expect(typeof serializePickerValue(fn)).toBe("string")
    expect(serializePickerValue(fn).length).toBeGreaterThan(0)

    expect(stringifyPickerValue(sym)).toBe("Symbol(red)")
    expect(stringifyPickerValue({ value: sym, label: "Red" })).toBe(
      "Symbol(red)",
    )
    expect(stringifyPickerValue(toJsonUndefined)).toBe("[object Object]")
    expect(
      serializeCommittedPickerValues([sym, toJsonUndefined], true),
    ).toEqual(["Symbol(red)", "[object Object]"])
  })
})
