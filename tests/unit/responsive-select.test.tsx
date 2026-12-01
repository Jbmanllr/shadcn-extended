import { isValidElement } from "react"
import { renderToString } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ResponsiveSelectDemo } from "../../registry/base/examples/responsive-select-demo"
import { ResponsiveProvider } from "@/components/ui/responsive-provider"
import {
  ResponsiveSelect,
  ResponsiveSelectApply,
  ResponsiveSelectCancel,
  ResponsiveSelectClear,
  ResponsiveSelectContent,
  ResponsiveSelectDescription,
  ResponsiveSelectFooter,
  ResponsiveSelectGroup,
  ResponsiveSelectHeader,
  ResponsiveSelectItem,
  ResponsiveSelectItemContent,
  ResponsiveSelectItemDescription,
  ResponsiveSelectItemMedia,
  ResponsiveSelectItemTitle,
  ResponsiveSelectLabel,
  ResponsiveSelectReset,
  ResponsiveSelectScrollDownButton,
  ResponsiveSelectScrollUpButton,
  ResponsiveSelectSeparator,
  ResponsiveSelectTitle,
  ResponsiveSelectTrigger,
  ResponsiveSelectValue,
  buildSelectItemsIndex,
  resolveSelectValueLabel,
} from "@/components/ui/responsive-select"

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

describe("resolveSelectValueLabel (7-tier Base UI precedence)", () => {
  it("Tier 1: prioritizes children render function over static children, placeholder, itemToStringLabel, and items", () => {
    const result = resolveSelectValueLabel({
      value: "us",
      items: { us: "United States" },
      itemToStringLabel: () => "From formatter",
      placeholder: "Choose a country",
      children: (val) => `Custom:${String(val)}`,
    })

    expect(result).toBe("Custom:us")
  })

  it("Tier 2: prioritizes static children over placeholder, itemToStringLabel, object.label, and items", () => {
    const result = resolveSelectValueLabel({
      value: { value: "us", label: "Object Label" },
      items: [{ value: "us", label: "Array Label" }],
      itemToStringLabel: () => "From formatter",
      placeholder: "Choose a country",
      children: "Static Override",
    })

    expect(result).toBe("Static Override")
  })

  it("Tier 3: uses placeholder when empty unless items contains a null-valued option with a label", () => {
    // Empty single value without null item -> placeholder
    expect(
      resolveSelectValueLabel({
        value: null,
        items: [{ value: "us", label: "United States" }],
        placeholder: "Select a country",
      }),
    ).toBe("Select a country")

    // Empty multiple array without null item -> placeholder
    expect(
      resolveSelectValueLabel({
        value: [],
        multiple: true,
        items: [{ value: "us", label: "United States" }],
        placeholder: "Select countries",
      }),
    ).toBe("Select countries")

    // Array items containing { value: null, label: "All regions" } supersedes placeholder!
    expect(
      resolveSelectValueLabel({
        value: null,
        items: [
          { value: null, label: "All regions" },
          { value: "us", label: "United States" },
        ],
        placeholder: "Select a region",
      }),
    ).toBe("All regions")

    // Grouped items containing { value: null, label: "None" } supersedes placeholder!
    expect(
      resolveSelectValueLabel({
        value: null,
        items: [
          {
            value: "Defaults",
            items: [{ value: null, label: "No assignee" }],
          },
          {
            value: "Team",
            items: [{ value: "ada", label: "Ada Lovelace" }],
          },
        ],
        placeholder: "Choose assignee",
      }),
    ).toBe("No assignee")

    // Record items containing "null" key supersedes placeholder!
    expect(
      resolveSelectValueLabel({
        value: null,
        items: { null: "Unassigned", ada: "Ada Lovelace" },
        placeholder: "Choose assignee",
      }),
    ).toBe("Unassigned")
  })

  it("Tier 4: prioritizes itemToStringLabel over object.label and items", () => {
    const result = resolveSelectValueLabel({
      value: { id: "eu-west", label: "Object Label" },
      items: [
        {
          value: { id: "eu-west", label: "Object Label" },
          label: "Items Label",
        },
      ],
      itemToStringLabel: (v) => `Region(${v.id})`,
    })

    expect(result).toBe("Region(eu-west)")
  })

  it("Tier 5: reads object value.label when itemToStringLabel is absent", () => {
    const result = resolveSelectValueLabel({
      value: { value: "pro", label: "Pro Plan" },
      items: [{ value: "pro", label: "Items Label" }],
    })

    expect(result).toBe("Pro Plan")
  })

  it("Tier 6: resolves via O(1) Map-indexed flat/grouped items and Object.hasOwn Record, joining multiple with ', '", () => {
    // Plain record with Object.hasOwn protection against prototype properties
    const recordItems: Record<string, string> = {
      us: "United States",
      fr: "France",
      jp: "Japan",
    }
    expect(
      resolveSelectValueLabel({
        value: "fr",
        items: recordItems,
      }),
    ).toBe("France")
    // Prototype key "toString" must NOT resolve to Function.prototype.toString!
    expect(
      resolveSelectValueLabel({
        value: "toString",
        items: recordItems,
      }),
    ).toBe("toString")

    // Flat & grouped array items pre-indexed into Map for O(1) lookup
    const groupedItems = [
      {
        value: "Americas",
        items: [
          { value: "us", label: "United States" },
          { value: "ca", label: "Canada" },
        ],
      },
      {
        value: "Europe",
        items: [{ value: "fr", label: "France" }],
      },
    ] as const

    const itemsIndex = buildSelectItemsIndex(groupedItems)
    expect(itemsIndex).toBeInstanceOf(Map)
    expect(itemsIndex?.get("ca")).toBe("Canada")

    expect(
      resolveSelectValueLabel({
        value: "ca",
        items: groupedItems,
        itemsIndex,
      }),
    ).toBe("Canada")

    // Object value without explicit label matched via value.value
    expect(
      resolveSelectValueLabel({
        value: { value: "fr" },
        items: groupedItems,
        itemsIndex,
      }),
    ).toBe("France")

    // Multiple string labels joined with ", "
    expect(
      resolveSelectValueLabel({
        value: ["us", "fr", "ca"],
        multiple: true,
        items: groupedItems,
        itemsIndex,
      }),
    ).toBe("United States, France, Canada")

    // Multiple ReactNode labels preserve nodes joined with ", "
    const richResult = resolveSelectValueLabel({
      value: ["us", "fr"],
      multiple: true,
      items: [
        { value: "us", label: <strong>US</strong> },
        { value: "fr", label: <em>FR</em> },
      ],
    })
    expect(Array.isArray(richResult)).toBe(true)
    const rendered = renderToString(<span>{richResult}</span>)
    expect(rendered).toBe("<span><strong>US</strong>, <em>FR</em></span>")
    expect(isValidElement(<span>{richResult}</span>)).toBe(true)
  })

  it("Tier 7: falls back to serialized value when unmatched or no label source exists", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    expect(
      resolveSelectValueLabel({
        value: "raw-id",
        warn: false,
      }),
    ).toBe("raw-id")

    expect(
      resolveSelectValueLabel({
        value: 42,
        warn: false,
      }),
    ).toBe("42")

    expect(
      resolveSelectValueLabel({
        value: { code: "DE" },
        warn: false,
      }),
    ).toBe('{"code":"DE"}')

    expect(
      resolveSelectValueLabel({
        value: null,
        warn: false,
      }),
    ).toBe("")

    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("emits a dev-only warning when primitive values lack items, itemToStringLabel, or children", () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    // Dev mode (default in Vitest): warns for primitive single & multiple values
    resolveSelectValueLabel({ value: "us-east-1" })
    expect(warnSpy).toHaveBeenCalledTimes(1)
    expect(warnSpy.mock.calls[0]?.[0]).toContain("ResponsiveSelectValue")

    warnSpy.mockClear()
    resolveSelectValueLabel({ value: ["us-east-1"], multiple: true })
    expect(warnSpy).toHaveBeenCalledTimes(1)

    // Does NOT warn when items, itemToStringLabel, or children is provided, or for empty/object values
    warnSpy.mockClear()
    resolveSelectValueLabel({
      value: "us-east-1",
      items: { "us-east-1": "US East" },
    })
    resolveSelectValueLabel({
      value: "us-east-1",
      itemToStringLabel: (v) => String(v),
    })
    resolveSelectValueLabel({ value: "us-east-1", children: "Custom" })
    resolveSelectValueLabel({ value: null })
    resolveSelectValueLabel({ value: [], multiple: true })
    resolveSelectValueLabel({ value: { value: "us", label: "US" } })
    expect(warnSpy).not.toHaveBeenCalled()

    // Production mode: never warns
    vi.stubEnv("NODE_ENV", "production")
    resolveSelectValueLabel({ value: "us-east-1" })
    expect(warnSpy).not.toHaveBeenCalled()
  })
})

describe("ResponsiveSelect SSR", () => {
  const REGION_ITEMS = [
    { value: "us-east", label: "US East (N. Virginia)" },
    { value: "eu-west", label: "EU West (Dublin)" },
    { value: "ap-northeast", label: "Asia Pacific (Tokyo)" },
  ] as const

  it("renders closed ResponsiveSelectValue deterministically across select, drawer, and sheet Surfaces during SSR", () => {
    const surfaces = [
      { label: "select", responsive: { base: "select" as const } },
      { label: "drawer", responsive: { base: "drawer" as const } },
      { label: "sheet", responsive: { base: "sheet" as const } },
    ] as const

    for (const entry of surfaces) {
      const html = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <ResponsiveSelect
            responsive={entry.responsive}
            items={REGION_ITEMS}
            defaultValue="eu-west"
            name="region"
          >
            <ResponsiveSelectTrigger aria-label="Deployment region">
              <ResponsiveSelectValue placeholder="Choose region" />
            </ResponsiveSelectTrigger>
            <ResponsiveSelectContent>
              <ResponsiveSelectHeader>
                <ResponsiveSelectTitle>Deployment region</ResponsiveSelectTitle>
                <ResponsiveSelectDescription>
                  Select the primary cluster.
                </ResponsiveSelectDescription>
              </ResponsiveSelectHeader>
              <ResponsiveSelectScrollUpButton />
              <ResponsiveSelectGroup>
                <ResponsiveSelectLabel>Regions</ResponsiveSelectLabel>
                {REGION_ITEMS.map((item) => (
                  <ResponsiveSelectItem key={item.value} value={item.value}>
                    <ResponsiveSelectItemMedia>●</ResponsiveSelectItemMedia>
                    <ResponsiveSelectItemContent>
                      <ResponsiveSelectItemTitle>
                        {item.label}
                      </ResponsiveSelectItemTitle>
                      <ResponsiveSelectItemDescription>
                        Low latency
                      </ResponsiveSelectItemDescription>
                    </ResponsiveSelectItemContent>
                  </ResponsiveSelectItem>
                ))}
              </ResponsiveSelectGroup>
              <ResponsiveSelectSeparator />
              <ResponsiveSelectScrollDownButton />
              <ResponsiveSelectFooter>
                <ResponsiveSelectClear />
                <ResponsiveSelectReset />
                <ResponsiveSelectCancel />
                <ResponsiveSelectApply />
              </ResponsiveSelectFooter>
            </ResponsiveSelectContent>
          </ResponsiveSelect>
        </ResponsiveProvider>,
      )

      expect(html).toContain("EU West (Dublin)")
      expect(html).toContain('data-slot="select-trigger"')
      expect(html).toContain('role="combobox"')
      expect(html).toContain('aria-haspopup="listbox"')
      expect(html).toContain('name="region"')
      expect(html).toContain('value="eu-west"')
    }
  })

  it("renders placeholder and multiple labels cleanly on SSR including hidden multiple inputs on adapted Surfaces", () => {
    const placeholderHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveSelect responsive={{ base: "drawer" }} items={REGION_ITEMS}>
          <ResponsiveSelectTrigger aria-label="Region">
            <ResponsiveSelectValue placeholder="Select a region" />
          </ResponsiveSelectTrigger>
          <ResponsiveSelectContent>
            <ResponsiveSelectGroup>
              <ResponsiveSelectItem value="us-east">
                US East
              </ResponsiveSelectItem>
            </ResponsiveSelectGroup>
          </ResponsiveSelectContent>
        </ResponsiveSelect>
      </ResponsiveProvider>,
    )

    expect(placeholderHtml).toContain("Select a region")
    expect(placeholderHtml).toContain('data-placeholder=""')

    const multipleHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <ResponsiveSelect
          responsive={{ base: "sheet" }}
          multiple
          items={REGION_ITEMS}
          defaultValue={["us-east", "ap-northeast"]}
          name="regions"
        >
          <ResponsiveSelectTrigger aria-label="Regions">
            <ResponsiveSelectValue placeholder="Select regions" />
          </ResponsiveSelectTrigger>
          <ResponsiveSelectContent>
            <ResponsiveSelectGroup>
              <ResponsiveSelectItem value="us-east">
                US East
              </ResponsiveSelectItem>
              <ResponsiveSelectItem value="ap-northeast">
                Tokyo
              </ResponsiveSelectItem>
            </ResponsiveSelectGroup>
          </ResponsiveSelectContent>
        </ResponsiveSelect>
      </ResponsiveProvider>,
    )

    expect(multipleHtml).toContain(
      "US East (N. Virginia), Asia Pacific (Tokyo)",
    )
    expect(multipleHtml).toContain('name="regions"')
    expect(multipleHtml).toContain('value="us-east"')
    expect(multipleHtml).toContain('value="ap-northeast"')
  })

  it("renders ResponsiveSelectDemo cleanly during SSR", () => {
    const html = renderToString(<ResponsiveSelectDemo />)
    expect(html).toContain("EU West (Dublin)")
    expect(html).toContain("US East (N. Virginia), Asia Pacific (Tokyo)")
    expect(html).toContain('name="primary_region"')
    expect(html).toContain('name="replica_regions"')
  })
})
