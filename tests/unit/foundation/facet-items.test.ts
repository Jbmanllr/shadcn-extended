import { describe, expect, it } from "vitest"

import {
  createFacetItems,
  flattenFacetVirtualRows,
  groupFacetOptions,
  isFacetItemCollection,
  isGroupedFacetItems,
  mergeFacetPages,
  type FacetGroup,
  type FacetOption,
  type FacetVirtualModel,
  type FacetVirtualRow,
} from "@/lib/facet-items"

const STATUS_OPTIONS: readonly FacetOption<string>[] = [
  { value: "backlog", label: "Backlog", count: 12 },
  { value: "todo", label: "Todo", count: 8 },
  { value: "in-progress", label: "In Progress", count: 5 },
  { value: "done", label: "Done", count: 0 },
]

describe("createFacetItems (flat)", () => {
  it("indexes flat options in O(1) with deterministic fallbacks and flat metadata", () => {
    const collection = createFacetItems(STATUS_OPTIONS)

    expect(isFacetItemCollection(collection)).toBe(true)
    expect(isFacetItemCollection(STATUS_OPTIONS)).toBe(false)
    expect(isFacetItemCollection(null)).toBe(false)
    expect(isFacetItemCollection("backlog")).toBe(false)

    expect(collection.isGrouped).toBe(false)
    expect(collection.groups).toBeNull()
    expect(collection.size).toBe(4)
    expect(collection.items).toEqual(STATUS_OPTIONS)
    expect(collection.values).toEqual([
      "backlog",
      "todo",
      "in-progress",
      "done",
    ])
    expect(collection.byValue.get("in-progress")).toEqual(STATUS_OPTIONS[2])
    expect(collection.labelByValue.get("done")).toBe("Done")
    expect(collection.getItem("todo")).toEqual(STATUS_OPTIONS[1])
    expect(collection.getItem("missing")).toBeUndefined()
    expect(collection.getLabel("backlog")).toBe("Backlog")
    expect(collection.getLabel("missing")).toBe("missing")
    expect(collection.has("done")).toBe(true)
    expect(collection.has("missing")).toBe(false)
  })

  it("handles empty arrays, first-occurrence deduplication, and custom getValue/getLabel accessors", () => {
    const empty = createFacetItems([])
    expect(empty.isGrouped).toBe(false)
    expect(empty.groups).toBeNull()
    expect(empty.size).toBe(0)
    expect(empty.items).toEqual([])
    expect(empty.values).toEqual([])

    const deduped = createFacetItems([
      { value: "open", label: "Open (First)" },
      { value: "closed", label: "Closed" },
      { value: "open", label: "Open (Duplicate)" },
    ])
    expect(deduped.size).toBe(2)
    expect(deduped.values).toEqual(["open", "closed"])
    expect(deduped.getLabel("open")).toBe("Open (First)")

    interface TagRecord {
      readonly id: "bug" | "feat"
      readonly title: string
    }
    const rawTags: readonly TagRecord[] = [
      { id: "bug", title: "Bug" },
      { id: "feat", title: "Feature" },
      { id: "bug", title: "Bug Duplicate" },
    ]
    const indexed = createFacetItems(rawTags, {
      getValue: (tag) => tag.id,
      getLabel: (tag) => tag.title,
    })
    expect(indexed.isGrouped).toBe(false)
    expect(indexed.groups).toBeNull()
    expect(indexed.size).toBe(2)
    expect(indexed.getItem("bug")).toEqual({ value: "bug", label: "Bug" })
    expect(indexed.getLabel("feat")).toBe("Feature")
  })
})

describe("isGroupedFacetItems and createFacetItems (grouped)", () => {
  const GROUPED_STATUS: readonly FacetGroup<FacetOption<string>>[] = [
    {
      value: "active",
      label: "Active",
      items: [
        { value: "todo", label: "Todo", count: 8 },
        { value: "in-progress", label: "In Progress", count: 5 },
      ],
    },
    {
      value: "completed",
      label: "Completed",
      items: [{ value: "done", label: "Done", count: 0 }],
    },
  ]

  it("distinguishes grouped arrays from flat arrays, empty arrays, and nullish values", () => {
    expect(isGroupedFacetItems(GROUPED_STATUS)).toBe(true)
    expect(isGroupedFacetItems(STATUS_OPTIONS)).toBe(false)
    expect(isGroupedFacetItems([])).toBe(false)
    expect(isGroupedFacetItems(undefined)).toBe(false)
    expect(isGroupedFacetItems(null)).toBe(false)
  })

  it("indexes grouped collections with O(1) leaf lookup, first-occurrence deduplication across groups, and preserved group metadata", () => {
    const groupedWithDupes: readonly FacetGroup<FacetOption<string>>[] = [
      {
        value: "active",
        label: "Active",
        items: [
          { value: "todo", label: "Todo (First)" },
          { value: "in-progress", label: "In Progress" },
          { value: "todo", label: "Todo (Intra-group Duplicate)" },
        ],
      },
      {
        value: "empty",
        label: "Empty",
        items: [],
      },
      {
        value: "completed",
        label: "Completed",
        items: [
          {
            value: "in-progress",
            label: "In Progress (Cross-group Duplicate)",
          },
          { value: "done", label: "Done" },
        ],
      },
    ]

    const collection = createFacetItems(groupedWithDupes)

    expect(isFacetItemCollection(collection)).toBe(true)
    expect(collection.isGrouped).toBe(true)
    expect(collection.size).toBe(3)
    expect(collection.values).toEqual(["todo", "in-progress", "done"])
    expect(collection.getLabel("todo")).toBe("Todo (First)")
    expect(collection.getLabel("in-progress")).toBe("In Progress")
    expect(collection.getItem("done")).toEqual({ value: "done", label: "Done" })
    expect(collection.has("done")).toBe(true)
    expect(collection.has("missing")).toBe(false)

    expect(collection.groups).toEqual([
      {
        value: "active",
        label: "Active",
        items: [
          { value: "todo", label: "Todo (First)" },
          { value: "in-progress", label: "In Progress" },
        ],
      },
      {
        value: "empty",
        label: "Empty",
        items: [],
      },
      {
        value: "completed",
        label: "Completed",
        items: [{ value: "done", label: "Done" }],
      },
    ])
  })

  it("supports custom getValue/getLabel accessors on grouped raw data", () => {
    interface RawEntry {
      readonly code: string
      readonly name: string
    }
    const rawGroups = [
      {
        value: "primary",
        label: "Primary",
        items: [
          { code: "us", name: "United States" },
          { code: "fr", name: "France" },
        ] satisfies readonly RawEntry[],
      },
      {
        value: "secondary",
        label: undefined,
        items: [
          { code: "fr", name: "France Duplicate" },
          { code: "jp", name: "Japan" },
        ] satisfies readonly RawEntry[],
      },
    ]

    const collection = createFacetItems(rawGroups, {
      getValue: (entry) => entry.code,
      getLabel: (entry) => entry.name,
    })

    expect(collection.isGrouped).toBe(true)
    expect(collection.size).toBe(3)
    expect(collection.values).toEqual(["us", "fr", "jp"])
    expect(collection.getLabel("fr")).toBe("France")
    expect(collection.groups).toEqual([
      {
        value: "primary",
        label: "Primary",
        items: [
          { value: "us", label: "United States" },
          { value: "fr", label: "France" },
        ],
      },
      {
        value: "secondary",
        label: undefined,
        items: [{ value: "jp", label: "Japan" }],
      },
    ])
  })
})

describe("groupFacetOptions", () => {
  it("groups options by item.group in first-encounter order and places ungrouped options in an unlabeled section by default", () => {
    const items: readonly FacetOption<string>[] = [
      { value: "pinned", label: "Pinned" },
      { value: "todo", label: "Todo", group: "Active" },
      { value: "done", label: "Done", group: "Completed" },
      { value: "in-progress", label: "In Progress", group: "Active" },
      { value: "draft", label: "Draft", group: "   " },
    ]

    const groups = groupFacetOptions(items)
    expect(isGroupedFacetItems(groups)).toBe(true)
    expect(groups).toEqual([
      {
        value: "__ungrouped__",
        label: undefined,
        items: [
          { value: "pinned", label: "Pinned" },
          { value: "draft", label: "Draft", group: "   " },
        ],
      },
      {
        value: "Active",
        label: "Active",
        items: [
          { value: "todo", label: "Todo", group: "Active" },
          { value: "in-progress", label: "In Progress", group: "Active" },
        ],
      },
      {
        value: "Completed",
        label: "Completed",
        items: [{ value: "done", label: "Done", group: "Completed" }],
      },
    ])
  })

  it("supports custom getGroup, getGroupLabel, ungroupedValue, ungroupedLabel, and empty inputs", () => {
    expect(groupFacetOptions([])).toEqual([])

    interface PriorityOption extends FacetOption<string> {
      readonly tier?: "urgent" | "normal" | undefined
    }
    const items: readonly PriorityOption[] = [
      { value: "p0", label: "Critical", tier: "urgent" },
      { value: "p3", label: "Low" },
      { value: "p1", label: "High", tier: "urgent" },
      { value: "p2", label: "Medium", tier: "normal" },
    ]

    const groups = groupFacetOptions(items, {
      getGroup: (item) => item.tier,
      getGroupLabel: (groupValue) =>
        groupValue === "urgent" ? "Urgent Priorities" : "Standard Priorities",
      ungroupedValue: "other",
      ungroupedLabel: "Other",
    })

    expect(groups).toEqual([
      {
        value: "urgent",
        label: "Urgent Priorities",
        items: [
          { value: "p0", label: "Critical", tier: "urgent" },
          { value: "p1", label: "High", tier: "urgent" },
        ],
      },
      {
        value: "other",
        label: "Other",
        items: [{ value: "p3", label: "Low" }],
      },
      {
        value: "normal",
        label: "Standard Priorities",
        items: [{ value: "p2", label: "Medium", tier: "normal" }],
      },
    ])
  })

  it("omits the ungrouped section when every option belongs to a named group", () => {
    const groups = groupFacetOptions([
      { value: "a", label: "A", group: "G1" },
      { value: "b", label: "B", group: "G2" },
    ])
    expect(groups.map((g) => g.value)).toEqual(["G1", "G2"])
  })
})

describe("mergeFacetPages", () => {
  it("returns an empty array when pages are empty or contain only empty arrays", () => {
    expect(mergeFacetPages([])).toEqual([])
    expect(mergeFacetPages([[], []])).toEqual([])
  })

  it("merges flat pages in O(N) keeping first occurrence on duplicates within and across pages", () => {
    const page1: readonly FacetOption<string>[] = [
      { value: "a", label: "Alpha (p1)" },
      { value: "b", label: "Beta (p1)" },
      { value: "a", label: "Alpha (p1 dupe)" },
    ]
    const page2: readonly FacetOption<string>[] = [
      { value: "b", label: "Beta (p2 dupe)" },
      { value: "c", label: "Gamma (p2)" },
    ]

    const merged = mergeFacetPages([[], page1, page2])
    expect(isGroupedFacetItems(merged)).toBe(false)
    expect(merged).toEqual([
      { value: "a", label: "Alpha (p1)" },
      { value: "b", label: "Beta (p1)" },
      { value: "c", label: "Gamma (p2)" },
    ])
  })

  it("merges grouped pages by group value, preserves encounter order, adopts missing labels, and deduplicates leaf values globally", () => {
    const page1: readonly FacetGroup<FacetOption<string>>[] = [
      {
        value: "active",
        label: "Active",
        items: [
          { value: "todo", label: "Todo (p1)" },
          { value: "in-progress", label: "In Progress (p1)" },
        ],
      },
      {
        value: "archived",
        label: undefined,
        items: [{ value: "old", label: "Old" }],
      },
    ]
    const page2: readonly FacetGroup<FacetOption<string>>[] = [
      {
        value: "active",
        label: "Active (Should Not Override)",
        items: [
          { value: "in-progress", label: "In Progress (p2 dupe)" },
          { value: "review", label: "Review (p2)" },
        ],
      },
      {
        value: "archived",
        label: "Archived",
        items: [{ value: "legacy", label: "Legacy" }],
      },
      {
        value: "completed",
        label: "Completed",
        items: [
          { value: "todo", label: "Todo (Cross-Group Dupe)" },
          { value: "done", label: "Done" },
        ],
      },
    ]

    const merged = mergeFacetPages([[], page1, page2])
    expect(isGroupedFacetItems(merged)).toBe(true)
    expect(merged).toEqual([
      {
        value: "active",
        label: "Active",
        items: [
          { value: "todo", label: "Todo (p1)" },
          { value: "in-progress", label: "In Progress (p1)" },
          { value: "review", label: "Review (p2)" },
        ],
      },
      {
        value: "archived",
        label: "Archived",
        items: [
          { value: "old", label: "Old" },
          { value: "legacy", label: "Legacy" },
        ],
      },
      {
        value: "completed",
        label: "Completed",
        items: [{ value: "done", label: "Done" }],
      },
    ])
  })

  it("folds flat pages into an ungrouped bucket when mixed with grouped pages (flat+grouped and grouped+flat)", () => {
    const flatPage: readonly FacetOption<string>[] = [
      { value: "pinned", label: "Pinned (flat)" },
      { value: "todo", label: "Todo (flat)" },
    ]
    const groupedPage: readonly FacetGroup<FacetOption<string>>[] = [
      {
        value: "active",
        label: "Active",
        items: [
          { value: "todo", label: "Todo (grouped dupe)" },
          { value: "in-progress", label: "In Progress" },
        ],
      },
      {
        value: "__ungrouped__",
        label: "Other",
        items: [{ value: "misc", label: "Misc" }],
      },
    ]

    const flatThenGrouped = mergeFacetPages<FacetOption<string>>([
      [],
      flatPage,
      groupedPage,
    ])
    expect(isGroupedFacetItems(flatThenGrouped)).toBe(true)
    expect(Object.isFrozen(flatThenGrouped)).toBe(true)
    expect(flatThenGrouped).toEqual([
      {
        value: "__ungrouped__",
        label: "Other",
        items: [
          { value: "pinned", label: "Pinned (flat)" },
          { value: "todo", label: "Todo (flat)" },
          { value: "misc", label: "Misc" },
        ],
      },
      {
        value: "active",
        label: "Active",
        items: [{ value: "in-progress", label: "In Progress" }],
      },
    ])
    if (isGroupedFacetItems(flatThenGrouped)) {
      for (const group of flatThenGrouped) {
        expect(Object.isFrozen(group)).toBe(true)
        expect(Object.isFrozen(group.items)).toBe(true)
      }
      const indexed = createFacetItems(flatThenGrouped)
      expect(indexed.isGrouped).toBe(true)
      expect(indexed.values).toEqual(["pinned", "todo", "misc", "in-progress"])
    }

    const groupedFirst: readonly FacetGroup<FacetOption<string>>[] = [
      {
        value: "active",
        label: "Active",
        items: [{ value: "todo", label: "Todo (grouped)" }],
      },
    ]
    const trailingFlat: readonly FacetOption<string>[] = [
      { value: "todo", label: "Todo (flat dupe)" },
      { value: "loose", label: "Loose" },
    ]
    const allDupeFlat: readonly FacetOption<string>[] = [
      { value: "todo", label: "Todo (dupe again)" },
    ]

    const groupedThenFlat = mergeFacetPages<FacetOption<string>>([
      groupedFirst,
      trailingFlat,
    ])
    expect(isGroupedFacetItems(groupedThenFlat)).toBe(true)
    expect(groupedThenFlat).toEqual([
      {
        value: "active",
        label: "Active",
        items: [{ value: "todo", label: "Todo (grouped)" }],
      },
      {
        value: "__ungrouped__",
        label: undefined,
        items: [{ value: "loose", label: "Loose" }],
      },
    ])

    const groupedThenAllDupeFlat = mergeFacetPages<FacetOption<string>>([
      groupedFirst,
      allDupeFlat,
    ])
    expect(groupedThenAllDupeFlat).toEqual([
      {
        value: "active",
        label: "Active",
        items: [{ value: "todo", label: "Todo (grouped)" }],
      },
    ])
  })
})

describe("flattenFacetVirtualRows", () => {
  it("handles empty flat arrays and empty grouped arrays with immutable zero-leaf models", () => {
    const emptyFlat = flattenFacetVirtualRows([])
    expect(emptyFlat.rows).toEqual([])
    expect(emptyFlat.leafCount).toBe(0)
    expect(emptyFlat.leafToRow).toEqual([])
    expect(emptyFlat.isGrouped).toBe(false)
    expect(Object.isFrozen(emptyFlat)).toBe(true)
    expect(Object.isFrozen(emptyFlat.rows)).toBe(true)
    expect(Object.isFrozen(emptyFlat.leafToRow)).toBe(true)

    const onlyEmptyGroups = flattenFacetVirtualRows([
      { value: "empty-a", label: "Empty A", items: [] },
      { value: "empty-b", label: "Empty B", items: [] },
    ])
    expect(onlyEmptyGroups.rows).toEqual([])
    expect(onlyEmptyGroups.leafCount).toBe(0)
    expect(onlyEmptyGroups.leafToRow).toEqual([])
    expect(onlyEmptyGroups.isGrouped).toBe(true)
    expect(Object.isFrozen(onlyEmptyGroups)).toBe(true)

    const emptyGroupedCollection = flattenFacetVirtualRows(
      createFacetItems<FacetOption<string>>([], {
        getValue: (item) => item.value,
        getLabel: (item) => item.label,
        grouped: true,
      }),
    )
    expect(emptyGroupedCollection).toBe(onlyEmptyGroups)
    expect(emptyGroupedCollection.rows).toEqual([])
    expect(emptyGroupedCollection.leafCount).toBe(0)
    expect(emptyGroupedCollection.leafToRow).toEqual([])
    expect(emptyGroupedCollection.isGrouped).toBe(true)
    expect(Object.isFrozen(emptyGroupedCollection)).toBe(true)
  })

  it("flattens flat arrays and flat collections with 1-to-1 O(1) leafToRow mapping", () => {
    const model = flattenFacetVirtualRows(STATUS_OPTIONS)

    expect(model.isGrouped).toBe(false)
    expect(model.leafCount).toBe(4)
    expect(model.rows).toHaveLength(4)
    expect(model.leafToRow).toEqual([0, 1, 2, 3])
    expect(Object.isFrozen(model)).toBe(true)
    expect(Object.isFrozen(model.rows[0])).toBe(true)

    for (let leafIndex = 0; leafIndex < model.leafCount; leafIndex += 1) {
      const rowIndex = model.leafToRow[leafIndex]!
      const row = model.rows[rowIndex]!
      expect(row.kind).toBe("item")
      if (row.kind === "item") {
        expect(row.rowIndex).toBe(rowIndex)
        expect(row.leafIndex).toBe(leafIndex)
        expect(row.item).toEqual(STATUS_OPTIONS[leafIndex])
        expect(row.groupValue).toBeUndefined()
        expect(row.key).toBe(`item:${STATUS_OPTIONS[leafIndex]!.value}`)
      }
    }

    const fromCollection = flattenFacetVirtualRows(
      createFacetItems(STATUS_OPTIONS),
    )
    expect(fromCollection).toEqual(model)
  })

  it("flattens grouped arrays and collections, omits empty groups and ungrouped headers, and maintains exact O(1) leafToRow invariants", () => {
    const groups: readonly FacetGroup<FacetOption<string>>[] = [
      {
        value: "__ungrouped__",
        label: undefined,
        items: [{ value: "pinned", label: "Pinned" }],
      },
      {
        value: "empty",
        label: "Should Be Omitted",
        items: [],
      },
      {
        value: "active",
        label: "Active",
        items: [
          { value: "todo", label: "Todo" },
          { value: "in-progress", label: "In Progress" },
        ],
      },
      {
        value: "active-same-key-item",
        label: "Same Key",
        items: [{ value: "active-same-key-item", label: "Matching Value" }],
      },
    ]

    const model: FacetVirtualModel<FacetOption<string>> =
      flattenFacetVirtualRows(groups)

    expect(model.isGrouped).toBe(true)
    expect(model.leafCount).toBe(4)
    // Rows:
    // 0: item "pinned" (ungrouped -> no header row)
    // (empty group omitted)
    // 1: group "active"
    // 2: item "todo"
    // 3: item "in-progress"
    // 4: group "active-same-key-item"
    // 5: item "active-same-key-item"
    expect(model.rows).toHaveLength(6)
    expect(model.leafToRow).toEqual([0, 2, 3, 5])

    expect(model.rows[0]).toEqual({
      kind: "item",
      key: "item:pinned",
      rowIndex: 0,
      leafIndex: 0,
      item: { value: "pinned", label: "Pinned" },
      groupValue: "__ungrouped__",
    })
    expect(model.rows[1]).toEqual({
      kind: "group",
      key: "group:active",
      rowIndex: 1,
      groupValue: "active",
      label: "Active",
      itemCount: 2,
    })
    expect(model.rows[4]).toEqual({
      kind: "group",
      key: "group:active-same-key-item",
      rowIndex: 4,
      groupValue: "active-same-key-item",
      label: "Same Key",
      itemCount: 1,
    })
    expect(model.rows[5]).toEqual({
      kind: "item",
      key: "item:active-same-key-item",
      rowIndex: 5,
      leafIndex: 3,
      item: { value: "active-same-key-item", label: "Matching Value" },
      groupValue: "active-same-key-item",
    })

    // Ensure every row key is unique even when a group value matches an item value.
    const uniqueKeys = new Set(model.rows.map((row) => row.key))
    expect(uniqueKeys.size).toBe(model.rows.length)

    // Verify O(1) leafToRow round-trip invariant across every leaf index.
    const expectedLeafValues = [
      "pinned",
      "todo",
      "in-progress",
      "active-same-key-item",
    ]
    for (let leafIndex = 0; leafIndex < model.leafCount; leafIndex += 1) {
      const rowIndex = model.leafToRow[leafIndex]!
      const row: FacetVirtualRow<FacetOption<string>> = model.rows[rowIndex]!
      expect(row.kind).toBe("item")
      if (row.kind === "item") {
        expect(row.rowIndex).toBe(rowIndex)
        expect(row.leafIndex).toBe(leafIndex)
        expect(row.item.value).toBe(expectedLeafValues[leafIndex])
      }
    }

    const fromCollection = flattenFacetVirtualRows(createFacetItems(groups))
    expect(fromCollection).toEqual(model)
  })
})

describe("createFacetItems flat vs grouped disambiguation (astra:F12)", () => {
  it("supports explicit grouped: false for flat mapped records carrying value and items fields", () => {
    interface OrderRecord {
      readonly id: string
      readonly value: string
      readonly title: string
      readonly items: readonly string[]
    }

    const orders: readonly OrderRecord[] = [
      { id: "ord-1", value: "USD-100", title: "Order #1", items: [] },
      { id: "ord-2", value: "USD-200", title: "Order #2", items: ["sku-1"] },
    ]

    const flat = createFacetItems(orders, {
      getValue: (order) => order.id,
      getLabel: (order) => order.title,
      grouped: false,
    })

    expect(flat.isGrouped).toBe(false)
    expect(flat.groups).toBeNull()
    expect(flat.size).toBe(2)
    expect(flat.values).toEqual(["ord-1", "ord-2"])
    expect(flat.getLabel("ord-1")).toBe("Order #1")
    expect(flat.getLabel("ord-2")).toBe("Order #2")
  })

  it("requires every entry to match RawFacetGroup for auto-detection so heterogeneous records never crash", () => {
    interface MixedRecord {
      readonly id: string
      readonly value: string
      readonly title: string
      readonly items?: readonly string[]
    }

    const mixed: readonly MixedRecord[] = [
      { id: "rec-1", value: "v1", title: "Record 1", items: [] },
      { id: "rec-2", value: "v2", title: "Record 2" },
    ]

    expect(isGroupedFacetItems(mixed as never)).toBe(false)

    const indexed = createFacetItems(mixed, {
      getValue: (rec) => rec.id,
      getLabel: (rec) => rec.title,
    })

    expect(indexed.isGrouped).toBe(false)
    expect(indexed.groups).toBeNull()
    expect(indexed.size).toBe(2)
    expect(indexed.values).toEqual(["rec-1", "rec-2"])
    expect(indexed.getLabel("rec-2")).toBe("Record 2")
  })

  it("supports explicit grouped: true for empty and mapped grouped inputs", () => {
    const emptyGrouped = createFacetItems<{
      readonly code: string
      readonly name: string
    }>([], {
      getValue: (entry) => entry.code,
      getLabel: (entry) => entry.name,
      grouped: true,
    })
    expect(emptyGrouped.isGrouped).toBe(true)
    expect(emptyGrouped.groups).toEqual([])
    expect(emptyGrouped.size).toBe(0)
  })
})
