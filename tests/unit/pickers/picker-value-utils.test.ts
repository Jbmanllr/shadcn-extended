import { describe, expect, it } from "vitest"

import {
  hasLabelProp,
  hasValueProp,
  isLabeledItemGroup,
} from "@/lib/picker-value-utils"

describe("picker-value-utils", () => {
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
})
