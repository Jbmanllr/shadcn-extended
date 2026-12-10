import fs from "node:fs"
import path from "node:path"
import type { Select as SelectPrimitive } from "@base-ui/react/select"
import { renderToString } from "react-dom/server"
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  expectTypeOf,
  it,
  vi,
} from "vitest"

import type { UsePickerFormFieldOptions } from "@/components/ui/picker-form-field"
import type { SelectionCommitState } from "@/components/ui/selection-commit"

type FieldModule = typeof import("@base-ui/react/field")
type PickerFormFieldModule = typeof import("@/components/ui/picker-form-field")
type ResponsiveProviderModule =
  typeof import("@/components/ui/responsive-provider")
type SelectionCommitModule = typeof import("@/components/ui/selection-commit")
type SheetSurfaceModule = typeof import("@/components/ui/sheet-surface")
type AdaptiveSelectModule = typeof import("@/components/ui/adaptive-select")
type AdaptiveSelectDemoModule =
  typeof import("../../../registry/shadcn/examples/pickers/adaptive-select-demo")

let Field: FieldModule["Field"]
let attachPickerFormResetListener: PickerFormFieldModule["attachPickerFormResetListener"]
let ResponsiveProvider: ResponsiveProviderModule["ResponsiveProvider"]
let useSelectionCommitContext: SelectionCommitModule["useSelectionCommitContext"]
let sheetSurface: SheetSurfaceModule["sheetSurface"]
let AdaptiveSelectDemo: AdaptiveSelectDemoModule["AdaptiveSelectDemo"]
let AdaptiveSelect: AdaptiveSelectModule["AdaptiveSelect"]
let AdaptiveSelectApply: AdaptiveSelectModule["AdaptiveSelectApply"]
let AdaptiveSelectCancel: AdaptiveSelectModule["AdaptiveSelectCancel"]
let AdaptiveSelectClear: AdaptiveSelectModule["AdaptiveSelectClear"]
let AdaptiveSelectContent: AdaptiveSelectModule["AdaptiveSelectContent"]
let AdaptiveSelectDescription: AdaptiveSelectModule["AdaptiveSelectDescription"]
let AdaptiveSelectFooter: AdaptiveSelectModule["AdaptiveSelectFooter"]
let AdaptiveSelectGroup: AdaptiveSelectModule["AdaptiveSelectGroup"]
let AdaptiveSelectHeader: AdaptiveSelectModule["AdaptiveSelectHeader"]
let AdaptiveSelectItem: AdaptiveSelectModule["AdaptiveSelectItem"]
let AdaptiveSelectItemContent: AdaptiveSelectModule["AdaptiveSelectItemContent"]
let AdaptiveSelectItemDescription: AdaptiveSelectModule["AdaptiveSelectItemDescription"]
let AdaptiveSelectItemMedia: AdaptiveSelectModule["AdaptiveSelectItemMedia"]
let AdaptiveSelectItemTitle: AdaptiveSelectModule["AdaptiveSelectItemTitle"]
let AdaptiveSelectLabel: AdaptiveSelectModule["AdaptiveSelectLabel"]
let AdaptiveSelectReset: AdaptiveSelectModule["AdaptiveSelectReset"]
let AdaptiveSelectScrollDownButton: AdaptiveSelectModule["AdaptiveSelectScrollDownButton"]
let AdaptiveSelectScrollUpButton: AdaptiveSelectModule["AdaptiveSelectScrollUpButton"]
let AdaptiveSelectSeparator: AdaptiveSelectModule["AdaptiveSelectSeparator"]
let AdaptiveSelectTitle: AdaptiveSelectModule["AdaptiveSelectTitle"]
let AdaptiveSelectTrigger: AdaptiveSelectModule["AdaptiveSelectTrigger"]
let AdaptiveSelectValue: AdaptiveSelectModule["AdaptiveSelectValue"]
let buildSelectItemsIndex: AdaptiveSelectModule["buildSelectItemsIndex"]
let resolveSelectValueLabel: AdaptiveSelectModule["resolveSelectValueLabel"]
let useAdaptiveSelect: AdaptiveSelectModule["useAdaptiveSelect"]

const pickerFormFieldCapture = {
  onCall: null as ((options: UsePickerFormFieldOptions) => void) | null,
}

beforeAll(async () => {
  vi.resetModules()
  vi.doMock("@/components/ui/picker-form-field", async (importOriginal) => {
    const actual = await importOriginal<PickerFormFieldModule>()
    return {
      ...actual,
      usePickerFormField<TValue = unknown>(
        options: UsePickerFormFieldOptions<TValue>,
      ) {
        pickerFormFieldCapture.onCall?.(options as UsePickerFormFieldOptions)
        return actual.usePickerFormField(options)
      },
    }
  })

  const [
    fieldMod,
    pickerFormFieldMod,
    responsiveProviderMod,
    selectionCommitMod,
    sheetSurfaceMod,
    selectMod,
    demoMod,
  ] = await Promise.all([
    import("@base-ui/react/field"),
    import("@/components/ui/picker-form-field"),
    import("@/components/ui/responsive-provider"),
    import("@/components/ui/selection-commit"),
    import("@/components/ui/sheet-surface"),
    import("@/components/ui/adaptive-select"),
    import("../../../registry/shadcn/examples/pickers/adaptive-select-demo"),
  ])

  ;({ Field } = fieldMod)
  ;({ attachPickerFormResetListener } = pickerFormFieldMod)
  ;({ ResponsiveProvider } = responsiveProviderMod)
  ;({ useSelectionCommitContext } = selectionCommitMod)
  ;({ sheetSurface } = sheetSurfaceMod)
  ;({ AdaptiveSelectDemo } = demoMod)
  ;({
    AdaptiveSelect,
    AdaptiveSelectApply,
    AdaptiveSelectCancel,
    AdaptiveSelectClear,
    AdaptiveSelectContent,
    AdaptiveSelectDescription,
    AdaptiveSelectFooter,
    AdaptiveSelectGroup,
    AdaptiveSelectHeader,
    AdaptiveSelectItem,
    AdaptiveSelectItemContent,
    AdaptiveSelectItemDescription,
    AdaptiveSelectItemMedia,
    AdaptiveSelectItemTitle,
    AdaptiveSelectLabel,
    AdaptiveSelectReset,
    AdaptiveSelectScrollDownButton,
    AdaptiveSelectScrollUpButton,
    AdaptiveSelectSeparator,
    AdaptiveSelectTitle,
    AdaptiveSelectTrigger,
    AdaptiveSelectValue,
    buildSelectItemsIndex,
    resolveSelectValueLabel,
    useAdaptiveSelect,
  } = selectMod)
})

afterAll(() => {
  vi.doUnmock("@/components/ui/picker-form-field")
  vi.resetModules()
})

afterEach(() => {
  pickerFormFieldCapture.onCall = null
  vi.useRealTimers()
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
    expect(warnSpy.mock.calls[0]?.[0]).toContain("AdaptiveSelectValue")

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

describe("AdaptiveSelect SSR", () => {
  const REGION_ITEMS = [
    { value: "us-east", label: "US East (N. Virginia)" },
    { value: "eu-west", label: "EU West (Dublin)" },
    { value: "ap-northeast", label: "Asia Pacific (Tokyo)" },
  ] as const

  it("renders closed AdaptiveSelectValue deterministically across select, drawer, and sheet Surfaces during SSR", () => {
    const surfaces = [
      { label: "select", responsive: { base: "select" as const } },
      { label: "drawer", responsive: { base: "drawer" as const } },
      { label: "sheet", responsive: { base: "sheet" as const } },
    ] as const

    for (const entry of surfaces) {
      const html = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveSelect
            responsive={entry.responsive}
            sheetSurface={sheetSurface}
            items={REGION_ITEMS}
            defaultValue="eu-west"
            name="region"
          >
            <AdaptiveSelectTrigger aria-label="Deployment region">
              <AdaptiveSelectValue placeholder="Choose region" />
            </AdaptiveSelectTrigger>
            <AdaptiveSelectContent>
              <AdaptiveSelectHeader>
                <AdaptiveSelectTitle>Deployment region</AdaptiveSelectTitle>
                <AdaptiveSelectDescription>
                  Select the primary cluster.
                </AdaptiveSelectDescription>
              </AdaptiveSelectHeader>
              <AdaptiveSelectScrollUpButton />
              <AdaptiveSelectGroup>
                <AdaptiveSelectLabel>Regions</AdaptiveSelectLabel>
                {REGION_ITEMS.map((item) => (
                  <AdaptiveSelectItem key={item.value} value={item.value}>
                    <AdaptiveSelectItemMedia>●</AdaptiveSelectItemMedia>
                    <AdaptiveSelectItemContent>
                      <AdaptiveSelectItemTitle>
                        {item.label}
                      </AdaptiveSelectItemTitle>
                      <AdaptiveSelectItemDescription>
                        Low latency
                      </AdaptiveSelectItemDescription>
                    </AdaptiveSelectItemContent>
                  </AdaptiveSelectItem>
                ))}
              </AdaptiveSelectGroup>
              <AdaptiveSelectSeparator />
              <AdaptiveSelectScrollDownButton />
              <AdaptiveSelectFooter>
                <AdaptiveSelectClear />
                <AdaptiveSelectReset />
                <AdaptiveSelectCancel />
                <AdaptiveSelectApply />
              </AdaptiveSelectFooter>
            </AdaptiveSelectContent>
          </AdaptiveSelect>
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
        <AdaptiveSelect responsive={{ base: "drawer" }} items={REGION_ITEMS}>
          <AdaptiveSelectTrigger aria-label="Region">
            <AdaptiveSelectValue placeholder="Select a region" />
          </AdaptiveSelectTrigger>
          <AdaptiveSelectContent>
            <AdaptiveSelectGroup>
              <AdaptiveSelectItem value="us-east">US East</AdaptiveSelectItem>
            </AdaptiveSelectGroup>
          </AdaptiveSelectContent>
        </AdaptiveSelect>
      </ResponsiveProvider>,
    )

    expect(placeholderHtml).toContain("Select a region")
    expect(placeholderHtml).toContain('data-placeholder=""')

    const multipleHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveSelect
          responsive={{ base: "sheet" }}
          sheetSurface={sheetSurface}
          multiple
          items={REGION_ITEMS}
          defaultValue={["us-east", "ap-northeast"]}
          name="regions"
        >
          <AdaptiveSelectTrigger aria-label="Regions">
            <AdaptiveSelectValue placeholder="Select regions" />
          </AdaptiveSelectTrigger>
          <AdaptiveSelectContent>
            <AdaptiveSelectGroup>
              <AdaptiveSelectItem value="us-east">US East</AdaptiveSelectItem>
              <AdaptiveSelectItem value="ap-northeast">
                Tokyo
              </AdaptiveSelectItem>
            </AdaptiveSelectGroup>
          </AdaptiveSelectContent>
        </AdaptiveSelect>
      </ResponsiveProvider>,
    )

    expect(multipleHtml).toContain(
      "US East (N. Virginia), Asia Pacific (Tokyo)",
    )
    expect(multipleHtml).toContain('name="regions"')
    expect(multipleHtml).toContain('value="us-east"')
    expect(multipleHtml).toContain('value="ap-northeast"')
  })

  it("renders AdaptiveSelectDemo cleanly during SSR", () => {
    const html = renderToString(<AdaptiveSelectDemo />)
    expect(html).toContain("EU West (Dublin)")
    expect(html).toContain("US East (N. Virginia), Asia Pacific (Tokyo)")
    expect(html).toContain("Warm standby (sub-minute RTO)")
    expect(html).toContain('name="primary_region"')
    expect(html).toContain('name="replica_regions"')
    expect(html).toContain('name="failover_tier"')
    expect(html).toContain('data-size="sm"')
    expect(html).toContain('aria-readonly="true"')
    expect(html).toContain('disabled=""')
  })
})

describe("AdaptiveSelect audit fixes", () => {
  it("infers numeric Value generic from parameterized AdaptiveSelectItems<Value>", () => {
    const numericItems = [
      { value: 1, label: "One" },
      { value: 2, label: "Two" },
    ]
    const handleNumericChange = (next: number | null) => {
      expectTypeOf(next).toEqualTypeOf<number | null>()
    }

    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveSelect
          responsive={{ base: "drawer" }}
          items={numericItems}
          defaultValue={1}
          onValueChange={(next) => {
            expectTypeOf(next).toEqualTypeOf<number | null>()
            handleNumericChange(next)
          }}
        >
          <AdaptiveSelectTrigger aria-label="Numeric select">
            <AdaptiveSelectValue placeholder="Choose number" />
          </AdaptiveSelectTrigger>
          <AdaptiveSelectContent>
            <AdaptiveSelectGroup>
              <AdaptiveSelectItem value={1}>One</AdaptiveSelectItem>
              <AdaptiveSelectItem value={2}>Two</AdaptiveSelectItem>
            </AdaptiveSelectGroup>
          </AdaptiveSelectContent>
        </AdaptiveSelect>
      </ResponsiveProvider>,
    )

    expect(html).toContain("One")
  })

  it("populates sr-only validation proxy input with the actual serialized value on adapted surfaces", () => {
    const singleHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveSelect
          responsive={{ base: "drawer" }}
          items={[
            { value: "eu-west", label: "EU West" },
            { value: "us-east", label: "US East" },
          ]}
          defaultValue="eu-west"
          required
        >
          <AdaptiveSelectTrigger aria-label="Region">
            <AdaptiveSelectValue />
          </AdaptiveSelectTrigger>
        </AdaptiveSelect>
      </ResponsiveProvider>,
    )

    expect(singleHtml).toMatch(
      /<input[^>]*data-slot="picker-form-field"[^>]*class="[^"]*sr-only[^"]*"[^>]*value="eu-west"|<input[^>]*value="eu-west"[^>]*data-slot="picker-form-field"[^>]*class="[^"]*sr-only[^"]*"/,
    )
    expect(singleHtml).not.toContain('value="1"')

    const emptyHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveSelect
          responsive={{ base: "sheet" }}
          sheetSurface={sheetSurface}
          items={[{ value: "eu-west", label: "EU West" }]}
          required
        >
          <AdaptiveSelectTrigger aria-label="Region">
            <AdaptiveSelectValue placeholder="Pick" />
          </AdaptiveSelectTrigger>
        </AdaptiveSelect>
      </ResponsiveProvider>,
    )

    expect(emptyHtml).toMatch(
      /<input[^>]*data-slot="picker-form-field"[^>]*class="[^"]*sr-only[^"]*"[^>]*value=""|<input[^>]*value=""[^>]*data-slot="picker-form-field"[^>]*class="[^"]*sr-only[^"]*"/,
    )

    const multiHtml = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveSelect
          responsive={{ base: "drawer" }}
          multiple
          items={[
            { value: "us-east", label: "US East" },
            { value: "ap-northeast", label: "Tokyo" },
          ]}
          defaultValue={["us-east", "ap-northeast"]}
        >
          <AdaptiveSelectTrigger aria-label="Regions">
            <AdaptiveSelectValue />
          </AdaptiveSelectTrigger>
        </AdaptiveSelect>
      </ResponsiveProvider>,
    )

    expect(multiHtml).toMatch(
      /<input[^>]*value="us-east,ap-northeast"[^>]*class="[^"]*sr-only[^"]*"|<input[^>]*class="[^"]*sr-only[^"]*"[^>]*value="us-east,ap-northeast"/,
    )
  })

  it("wraps stock Separator with role=presentation and aria-hidden=true on adapted surfaces and assigns unique per-label IDs inside one group", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveSelect responsive={{ base: "drawer" }}>
          <AdaptiveSelectGroup>
            <AdaptiveSelectLabel>Primary</AdaptiveSelectLabel>
            <AdaptiveSelectLabel>Secondary</AdaptiveSelectLabel>
          </AdaptiveSelectGroup>
          <AdaptiveSelectSeparator />
        </AdaptiveSelect>
      </ResponsiveProvider>,
    )

    expect(html).toContain('data-slot="select-separator"')
    expect(html).toContain('role="presentation"')
    expect(html).toContain('aria-hidden="true"')
    expect(html).not.toContain('role="separator"')
    expect(html).toContain('data-orientation="horizontal"')

    const labelIds = Array.from(
      html.matchAll(/id="([^"]+)"[^>]*data-slot="select-label"/g),
      (match) => match[1],
    )
    expect(labelIds).toHaveLength(2)
    expect(labelIds[0]).not.toBe(labelIds[1])
  })

  it("exposes cross-Surface render contracts on AdaptiveSelectContent and AdaptiveSelectTrigger", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveSelect responsive={{ base: "drawer" }} defaultValue="a">
          <AdaptiveSelectTrigger
            aria-label="Custom trigger"
            render={(props, state) => {
              expectTypeOf(state).toEqualTypeOf<SelectPrimitive.Trigger.State>()
              return (
                <button
                  {...props}
                  data-open-state={String(state.open)}
                  data-disabled-state={String(state.disabled)}
                  data-readonly-state={String(state.readOnly)}
                  data-popup-side={String(state.popupSide)}
                  data-value-state={String(state.value)}
                  data-placeholder-state={String(state.placeholder)}
                />
              )
            }}
          >
            <AdaptiveSelectValue placeholder="Pick" />
          </AdaptiveSelectTrigger>
          <AdaptiveSelectContent
            render={(props, state) => {
              expectTypeOf(state.open).toEqualTypeOf<boolean>()
              expectTypeOf(state.transitionStatus).toExtend<
                "starting" | "ending" | "idle" | undefined
              >()
              return (
                <section {...props} data-content-open={String(state.open)} />
              )
            }}
          >
            <AdaptiveSelectGroup>
              <AdaptiveSelectItem value="a">Alpha</AdaptiveSelectItem>
            </AdaptiveSelectGroup>
          </AdaptiveSelectContent>
        </AdaptiveSelect>
      </ResponsiveProvider>,
    )

    expect(html).toContain('data-open-state="false"')
    expect(html).toContain('data-disabled-state="false"')
    expect(html).toContain('data-readonly-state="false"')
    expect(html).toContain('data-popup-side="null"')
    expect(html).toContain('data-value-state="a"')
    expect(html).toContain('data-placeholder-state="false"')
  })

  it("forwards normalized resetValue to SelectionCommit and exposes resetValue, canClear, canReset, and discard on select context", () => {
    let commitState: SelectionCommitState<unknown> | null = null
    let selectContext: ReturnType<typeof useAdaptiveSelect<string>> | null =
      null

    function Probe() {
      commitState = useSelectionCommitContext().state
      selectContext = useAdaptiveSelect<string>()
      return null
    }

    renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveSelect
          multiple
          responsive={{ base: "drawer" }}
          value={["us-east", "eu-west"]}
          resetValue={["us-east"]}
          onValueChange={() => {}}
        >
          <Probe />
        </AdaptiveSelect>
      </ResponsiveProvider>,
    )

    expect(commitState!.resetValue).toEqual(["us-east"])
    expect(commitState!.canClear).toBe(true)
    expect(commitState!.canReset).toBe(true)
    expect(selectContext!.state.resetValue).toEqual(["us-east"])
    expect(selectContext!.state.canClear).toBe(true)
    expect(selectContext!.state.canReset).toBe(true)
    expect(typeof selectContext!.actions.discard).toBe("function")
  })

  it("omits data-placeholder when items include a null-valued option across all 3 Surfaces", () => {
    const nullItems = [
      { value: null, label: "All regions" },
      { value: "us-east", label: "US East" },
    ] as const

    for (const surface of ["select", "drawer", "sheet"] as const) {
      const html = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveSelect
            responsive={{ base: surface }}
            sheetSurface={sheetSurface}
            items={nullItems}
            defaultValue={null}
          >
            <AdaptiveSelectTrigger aria-label="Region">
              <AdaptiveSelectValue placeholder="Choose region" />
            </AdaptiveSelectTrigger>
          </AdaptiveSelect>
        </ResponsiveProvider>,
      )

      expect(html).toContain("All regions")
      expect(html).not.toContain('data-placeholder=""')
    }
  })

  it("forwards aria-required and data-required on AdaptiveSelectTrigger across all 3 Surfaces including staged select", () => {
    for (const entry of [
      { surface: "select" as const, commitMode: "staged" as const },
      { surface: "drawer" as const, commitMode: "staged" as const },
      { surface: "sheet" as const, commitMode: "staged" as const },
    ]) {
      const html = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveSelect
            responsive={{ base: entry.surface }}
            sheetSurface={sheetSurface}
            commitMode={entry.commitMode}
            required
            name="region"
            items={[{ value: "us-east", label: "US East" }]}
          >
            <AdaptiveSelectTrigger aria-label="Region">
              <AdaptiveSelectValue placeholder="Choose region" />
            </AdaptiveSelectTrigger>
          </AdaptiveSelect>
        </ResponsiveProvider>,
      )

      expect(html).toMatch(
        /<button[^>]*data-slot="select-trigger"[^>]*aria-required="true"|<button[^>]*aria-required="true"[^>]*data-slot="select-trigger"/,
      )
      expect(html).toMatch(
        /<button[^>]*data-slot="select-trigger"[^>]*data-required=""|<button[^>]*data-required=""[^>]*data-slot="select-trigger"/,
      )
    }
  })

  it("supports custom render and function-form style on adapted Group, Label, and Item without leaking nativeButton", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveSelect
          responsive={{ base: "drawer" }}
          defaultValue="us-east"
          items={[{ value: "us-east", label: "US East" }]}
        >
          <AdaptiveSelectGroup
            render={<section data-custom-group="yes" />}
            style={() => ({ paddingLeft: "12px" })}
          >
            <AdaptiveSelectLabel
              render={<h3 id="custom-group-label" data-custom-label="yes" />}
              style={() => ({ letterSpacing: "0.02em" })}
            >
              Regions
            </AdaptiveSelectLabel>
            <AdaptiveSelectItem
              value="us-east"
              disabled
              nativeButton={false}
              render={<article data-custom-item="yes" />}
              style={(state) => ({
                fontWeight: state.disabled ? 700 : 400,
              })}
            >
              US East
            </AdaptiveSelectItem>
          </AdaptiveSelectGroup>
        </AdaptiveSelect>
      </ResponsiveProvider>,
    )

    expect(html).toContain("<section")
    expect(html).toContain('data-custom-group="yes"')
    expect(html).toContain("padding-left:12px")
    expect(html).toContain("<h3")
    expect(html).toContain('id="custom-group-label"')
    expect(html).toContain('data-custom-label="yes"')
    expect(html).toContain("letter-spacing:0.02em")
    expect(html).toContain("<article")
    expect(html).toContain('data-custom-item="yes"')
    expect(html).toContain("font-weight:700")
    expect(html).not.toContain("nativeButton")
    expect(html).not.toContain("nativebutton")
    expect(errorSpy).not.toHaveBeenCalled()
  })

  it("forwards nativeButton={false} into adapted AdaptiveSelectTrigger custom render on Drawer and Sheet", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {})
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {})

    for (const surface of ["drawer", "sheet"] as const) {
      const html = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveSelect
            responsive={{ base: surface }}
            sheetSurface={sheetSurface}
            items={[{ value: "us-east", label: "US East" }]}
          >
            <AdaptiveSelectTrigger
              nativeButton={false}
              render={<div data-custom-trigger={surface} />}
            >
              <AdaptiveSelectValue placeholder="Choose region" />
            </AdaptiveSelectTrigger>
          </AdaptiveSelect>
        </ResponsiveProvider>,
      )

      expect(html).toContain(`<div`)
      expect(html).toContain(`data-custom-trigger="${surface}"`)
      expect(html).toContain('role="combobox"')
      expect(html).toContain('tabindex="0"')
      expect(html).not.toContain('type="button"')
      expect(html).not.toContain("nativeButton")
      expect(html).not.toContain("nativebutton")
    }

    expect(errorSpy).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  it("keeps data-placeholder on empty multiple-select even when items include a null-valued option", () => {
    const itemsWithNull = [
      { value: null, label: "All" },
      { value: "us-east", label: "US East" },
    ] as const

    for (const surface of ["select", "drawer", "sheet"] as const) {
      const html = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveSelect<string | null, true>
            multiple
            responsive={{ base: surface }}
            sheetSurface={sheetSurface}
            defaultValue={[]}
            items={itemsWithNull}
          >
            <AdaptiveSelectTrigger>
              <AdaptiveSelectValue placeholder="Choose..." />
            </AdaptiveSelectTrigger>
          </AdaptiveSelect>
        </ResponsiveProvider>,
      )

      expect(html).toContain('data-placeholder=""')
      expect(html).toContain("Choose...")
    }
  })

  it("inherits Field.Root name, disabled, invalid, and label on adapted and staged surfaces with zero duplicate named inputs", () => {
    for (const entry of [
      { surface: "drawer" as const, commitMode: "immediate" as const },
      { surface: "sheet" as const, commitMode: "staged" as const },
      { surface: "select" as const, commitMode: "staged" as const },
    ]) {
      const invalidHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <Field.Root name="region" invalid>
            <Field.Label>Deployment Region</Field.Label>
            <AdaptiveSelect
              responsive={{ base: entry.surface }}
              sheetSurface={sheetSurface}
              commitMode={entry.commitMode}
              defaultValue="eu-west"
              required
              items={[{ value: "eu-west", label: "EU West" }]}
            >
              <AdaptiveSelectTrigger>
                <AdaptiveSelectValue placeholder="Choose region" />
              </AdaptiveSelectTrigger>
            </AdaptiveSelect>
          </Field.Root>
        </ResponsiveProvider>,
      )

      const namedInputs = invalidHtml.match(/name="region"/g) ?? []
      expect(namedInputs).toHaveLength(1)
      expect(invalidHtml).toMatch(
        /<button[^>]*data-slot="select-trigger"[^>]*aria-invalid="true"|<button[^>]*aria-invalid="true"[^>]*data-slot="select-trigger"/,
      )
      expect(invalidHtml).toMatch(
        /<button[^>]*data-slot="select-trigger"[^>]*data-invalid=""|<button[^>]*data-invalid=""[^>]*data-slot="select-trigger"/,
      )
      // <Field.Label for="..."> matches the trigger button id across all 3 surfaces
      const labelFor = invalidHtml.match(/<label[^>]*for="([^"]+)"/)?.[1]
      expect(labelFor).toBeTruthy()
      expect(invalidHtml).toMatch(
        new RegExp(
          `<button[^>]*id="${labelFor}"[^>]*data-slot="select-trigger"|<button[^>]*data-slot="select-trigger"[^>]*id="${labelFor}"`,
        ),
      )
      // Stock SelectTrigger chevron icon + SelectValue mounted across all 3 surfaces
      expect(invalidHtml).toContain('data-slot="select-value"')
      expect(invalidHtml).toContain("<svg")
      // Exactly one required input (the PickerCommittedFormProxy validation Input, never the inert Select hidden input)
      const requiredInputs = invalidHtml.match(/<input[^>]*required=""/g) ?? []
      expect(requiredInputs).toHaveLength(1)

      const disabledHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <Field.Root name="region" disabled>
            <AdaptiveSelect
              responsive={{ base: entry.surface }}
              sheetSurface={sheetSurface}
              commitMode={entry.commitMode}
              defaultValue="eu-west"
              items={[{ value: "eu-west", label: "EU West" }]}
            >
              <AdaptiveSelectTrigger aria-label="Region">
                <AdaptiveSelectValue placeholder="Choose region" />
              </AdaptiveSelectTrigger>
            </AdaptiveSelect>
          </Field.Root>
        </ResponsiveProvider>,
      )

      expect(disabledHtml).toMatch(
        /<button[^>]*data-slot="select-trigger"[^>]*disabled=""|<button[^>]*disabled=""[^>]*data-slot="select-trigger"/,
      )
      expect(disabledHtml).toMatch(
        /<input[^>]*type="hidden"[^>]*name="region"[^>]*disabled=""|<input[^>]*type="hidden"[^>]*disabled=""[^>]*name="region"/,
      )
    }
  })

  it("preserves controlled required proxy validity across native form.reset() on Drawer, Sheet, and staged Select", () => {
    vi.useFakeTimers()

    for (const entry of [
      { surface: "drawer" as const, commitMode: "immediate" as const },
      { surface: "sheet" as const, commitMode: "staged" as const },
      { surface: "select" as const, commitMode: "staged" as const },
    ]) {
      let capturedOptions: UsePickerFormFieldOptions | null = null
      pickerFormFieldCapture.onCall = (options) => {
        capturedOptions = options
      }
      const onValueChange = vi.fn()

      const html = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveSelect
            responsive={{ base: entry.surface }}
            sheetSurface={sheetSurface}
            commitMode={entry.commitMode}
            value="us-east"
            required
            name="region"
            items={[
              { value: "us-east", label: "US East" },
              { value: "eu-west", label: "EU West" },
            ]}
            onValueChange={onValueChange}
          >
            <AdaptiveSelectTrigger aria-label="Region">
              <AdaptiveSelectValue placeholder="Choose region" />
            </AdaptiveSelectTrigger>
          </AdaptiveSelect>
        </ResponsiveProvider>,
      )

      expect(html).toContain('value="us-east"')
      expect(capturedOptions).not.toBeNull()
      expect(capturedOptions!.isControlled).toBe(true)

      const proxy = { value: "us-east", required: true }
      const listeners = new Set<(event: Event) => void>()
      const fakeForm = {
        addEventListener: (_type: string, fn: (event: Event) => void) => {
          listeners.add(fn)
        },
        removeEventListener: (_type: string, fn: (event: Event) => void) => {
          listeners.delete(fn)
        },
        checkValidity: () => !proxy.required || proxy.value.length > 0,
        reset: () => {
          // Native browser reset clears proxy DOM value back to empty when defaultValue was omitted
          proxy.value = ""
          for (const listener of listeners) {
            listener({ defaultPrevented: false } as Event)
          }
        },
      }

      const detach = attachPickerFormResetListener(
        fakeForm as unknown as HTMLFormElement,
        () => {
          const resetContext = {
            isControlled: Boolean(capturedOptions!.isControlled),
            initialDefaultValue: undefined,
          }
          capturedOptions!.onFormReset?.(resetContext)
          const expected = capturedOptions!.getResetProxyValue?.(resetContext)
          if (expected !== undefined) {
            proxy.value = expected
          }
        },
      )

      expect(fakeForm.checkValidity()).toBe(true)
      fakeForm.reset()
      vi.advanceTimersByTime(0)
      expect(proxy.value).toBe("us-east")
      expect(fakeForm.checkValidity()).toBe(true)
      expect(onValueChange).not.toHaveBeenCalled()
      detach()
    }
  })

  it("renders AdaptiveSelectValue outside AdaptiveSelectTrigger on adapted Drawer and Sheet without throwing SelectRootContext errors", () => {
    for (const surface of ["drawer", "sheet"] as const) {
      const selectedHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveSelect
            responsive={{ base: surface }}
            sheetSurface={sheetSurface}
            defaultValue="eu-west"
            items={[{ value: "eu-west", label: "EU West" }]}
          >
            <AdaptiveSelectValue
              data-testid="standalone-value"
              className="font-medium"
            />
            <AdaptiveSelectTrigger aria-label="Region">
              <AdaptiveSelectValue placeholder="Choose region" />
            </AdaptiveSelectTrigger>
          </AdaptiveSelect>
        </ResponsiveProvider>,
      )

      const standaloneTag =
        selectedHtml.match(
          /<span[^>]*data-testid="standalone-value"[^>]*>[^<]*<\/span>/,
        )?.[0] ?? ""
      expect(standaloneTag).toBeTruthy()
      expect(standaloneTag).toContain('data-slot="select-value"')
      expect(standaloneTag).toContain("flex flex-1 text-start font-medium")
      expect(standaloneTag).toContain(">EU West</span>")
      expect(standaloneTag).not.toContain("data-placeholder")

      const placeholderHtml = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveSelect
            responsive={{ base: surface }}
            sheetSurface={sheetSurface}
            items={[{ value: "eu-west", label: "EU West" }]}
          >
            <AdaptiveSelectValue
              placeholder="No region"
              render={<strong data-custom-val="yes" />}
            />
          </AdaptiveSelect>
        </ResponsiveProvider>,
      )

      expect(placeholderHtml).toContain("<strong")
      expect(placeholderHtml).toContain('data-custom-val="yes"')
      expect(placeholderHtml).toContain('data-slot="select-value"')
      expect(placeholderHtml).toContain('data-placeholder=""')
      expect(placeholderHtml).toContain("No region")
    }
  })

  it("uses RTL logical utilities on adapted select items and item content", () => {
    const html = renderToString(
      <ResponsiveProvider ssrBreakpoint="base">
        <AdaptiveSelect
          responsive={{ base: "sheet" }}
          sheetSurface={sheetSurface}
          value="eu-west"
          items={[{ value: "eu-west", label: "EU West" }]}
        >
          <AdaptiveSelectItem value="eu-west">
            <AdaptiveSelectItemContent>
              <AdaptiveSelectItemTitle>EU West</AdaptiveSelectItemTitle>
            </AdaptiveSelectItemContent>
          </AdaptiveSelectItem>
        </AdaptiveSelect>
      </ResponsiveProvider>,
    )
    expect(html).toContain("ps-3 pe-9")
    expect(html).toContain("text-start")
    expect(html).not.toMatch(/\b(pr-9|pl-3|right-3|text-left)\b/)
  })

  it("treats explicit empty-string option values as valid selections across Record, array, and grouped items without data-placeholder", () => {
    const arrayItems = [
      { value: "", label: "All categories" },
      { value: "books", label: "Books" },
    ] as const
    const groupedItems = [
      {
        value: "Default",
        items: [{ value: "", label: "All categories" }],
      },
      {
        value: "Catalog",
        items: [{ value: "books", label: "Books" }],
      },
    ] as const
    const recordItems = {
      "": "All categories",
      books: "Books",
    } as const

    for (const items of [arrayItems, groupedItems, recordItems]) {
      expect(
        resolveSelectValueLabel({
          value: "",
          items,
          placeholder: "Pick a category",
        }),
      ).toBe("All categories")

      // null still falls back to placeholder when only "" (not null) is defined
      expect(
        resolveSelectValueLabel({
          value: null,
          items,
          placeholder: "Pick a category",
        }),
      ).toBe("Pick a category")
    }

    // Without an explicit "" option, "" still shows placeholder
    expect(
      resolveSelectValueLabel({
        value: "",
        items: [{ value: "books", label: "Books" }],
        placeholder: "Pick a category",
      }),
    ).toBe("Pick a category")

    for (const surface of ["select", "drawer", "sheet"] as const) {
      const html = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveSelect
            responsive={{ base: surface }}
            sheetSurface={sheetSurface}
            items={arrayItems}
            defaultValue=""
          >
            <AdaptiveSelectTrigger aria-label="Category">
              <AdaptiveSelectValue placeholder="Pick a category" />
            </AdaptiveSelectTrigger>
          </AdaptiveSelect>
        </ResponsiveProvider>,
      )

      expect(html).toContain("All categories")
      expect(html).not.toContain('data-placeholder=""')
    }
  })

  it("resolves Record items for object values lacking .label via itemToStringValue or .value", () => {
    const recordItems = {
      us: "United States",
      fr: "France",
    } as const

    expect(
      resolveSelectValueLabel({
        value: { value: "us" },
        items: recordItems,
      }),
    ).toBe("United States")

    expect(
      resolveSelectValueLabel({
        value: { code: "fr" },
        items: recordItems,
        itemToStringValue: (v) => v.code,
      }),
    ).toBe("France")

    expect(
      resolveSelectValueLabel({
        value: [{ value: "us" }, { value: "fr" }],
        multiple: true,
        items: recordItems,
      }),
    ).toBe("United States, France")
  })

  it("passes full Base UI SelectTriggerState to function-form style and render identically on Drawer and Sheet without mounting an inert Select shell", () => {
    for (const surface of ["drawer", "sheet"] as const) {
      let capturedStyleState: SelectPrimitive.Trigger.State | null = null
      let capturedRenderState: SelectPrimitive.Trigger.State | null = null

      const html = renderToString(
        <ResponsiveProvider ssrBreakpoint="base">
          <AdaptiveSelect
            responsive={{ base: surface }}
            sheetSurface={sheetSurface}
            defaultValue="eu-west"
            readOnly
            aria-invalid="true"
            items={[{ value: "eu-west", label: "EU West" }]}
          >
            <AdaptiveSelectTrigger
              aria-label="Region"
              style={(state) => {
                capturedStyleState = state
                return {
                  opacity: state.readOnly ? 0.85 : 1,
                }
              }}
              render={(props, state) => {
                capturedRenderState = state
                return <button {...props} data-custom-trigger="yes" />
              }}
            >
              <AdaptiveSelectValue placeholder="Choose region" />
            </AdaptiveSelectTrigger>
          </AdaptiveSelect>
        </ResponsiveProvider>,
      )

      const expectedState: SelectPrimitive.Trigger.State = {
        open: false,
        disabled: false,
        readOnly: true,
        popupSide: null,
        value: "eu-west",
        placeholder: false,
        valid: false,
        touched: false,
        dirty: false,
        filled: true,
        focused: false,
      }
      expect(capturedStyleState).toEqual(expectedState)
      expect(capturedRenderState).toEqual(expectedState)
      expect(html).toContain("opacity:0.85")
      expect(html).toContain('data-custom-trigger="yes"')
      // Only the single PickerCommittedFormProxy validation input (zero inert Select hidden input)
      const inputs = html.match(/<input\b/g) ?? []
      expect(inputs).toHaveLength(1)
    }
  })

  it("enforces compile-time sheetSurface narrowing, falls back from provider sheet to drawer when omitted, and keeps zero sheet/responsive-overlay imports", () => {
    // Compile-time narrowing checks:
    const _validWithoutSheet = (
      <AdaptiveSelect
        responsive={{ base: "drawer", md: "select" }}
        items={[{ value: "a", label: "A" }]}
      />
    )
    const _validWithSheet = (
      <AdaptiveSelect
        responsive={{ base: "drawer", sm: "sheet", md: "select" }}
        sheetSurface={sheetSurface}
        sheetProps={{ disablePointerDismissal: true }}
        items={[{ value: "a", label: "A" }]}
      />
    )
    const _invalidSheetWithoutOptIn = (
      // @ts-expect-error `"sheet"` requires explicit `sheetSurface`
      <AdaptiveSelect
        responsive={{ base: "sheet" }}
        items={[{ value: "a", label: "A" }]}
      />
    )
    const _invalidSheetPropsWithoutOptIn = (
      // @ts-expect-error `sheetProps` requires explicit `sheetSurface`
      <AdaptiveSelect
        responsive={{ base: "drawer" }}
        sheetProps={{ disablePointerDismissal: true }}
        items={[{ value: "a", label: "A" }]}
      />
    )
    expect(_validWithoutSheet).toBeTruthy()
    expect(_validWithSheet).toBeTruthy()
    expect(_invalidSheetWithoutOptIn).toBeTruthy()
    expect(_invalidSheetPropsWithoutOptIn).toBeTruthy()

    // Runtime fallback guard: global ResponsiveProvider resolving "sheet" without sheetSurface falls back to "drawer".
    let fallbackSurface: string | null = null
    function SurfaceProbe() {
      fallbackSurface = useAdaptiveSelect().state.surface
      return null
    }
    const fallbackHtml = renderToString(
      <ResponsiveProvider
        ssrBreakpoint="base"
        defaultResponsive={{ base: "sheet" }}
      >
        <AdaptiveSelect
          items={[{ value: "eu-west", label: "EU West" }]}
          defaultValue="eu-west"
        >
          <SurfaceProbe />
          <AdaptiveSelectTrigger aria-label="Region">
            <AdaptiveSelectValue />
          </AdaptiveSelectTrigger>
        </AdaptiveSelect>
      </ResponsiveProvider>,
    )
    expect(fallbackSurface).toBe("drawer")
    expect(fallbackHtml).toContain('data-surface="drawer"')
    expect(fallbackHtml).not.toContain('data-surface="sheet"')

    // Static 0 B Sheet + zero monolithic overlay isolation
    const selectFiles = [
      "registry/shadcn/ui/pickers/adaptive-select.tsx",
      "registry/shadcn/ui/pickers/adaptive-select-core.tsx",
      "registry/shadcn/ui/pickers/adaptive-select-helpers.ts",
    ]
    for (const relPath of selectFiles) {
      const source = fs.readFileSync(
        path.resolve(process.cwd(), relPath),
        "utf8",
      )
      expect(source).not.toMatch(
        /@\/(?:components\/ui|lib)\/responsive-overlay(?:-controller|-helpers|-focus)?["']/,
      )
      expect(source).not.toMatch(/@\/components\/ui\/sheet(?:-surface)?["']/)
    }
  })
})
