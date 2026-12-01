import { renderToString } from "react-dom/server"
import { describe, expect, it } from "vitest"

import {
  ResponsiveCombobox,
  ResponsiveComboboxChip,
  ResponsiveComboboxChips,
  ResponsiveComboboxChipsInput,
  ResponsiveComboboxContent,
  ResponsiveComboboxEmpty,
  ResponsiveComboboxFooter,
  ResponsiveComboboxInput,
  ResponsiveComboboxItem,
  ResponsiveComboboxList,
  ResponsiveComboboxSearch,
  ResponsiveComboboxTrigger,
  ResponsiveComboboxValue,
  createComboboxItems,
} from "@/components/ui/responsive-combobox"
import { ResponsiveComboboxDemo } from "../../registry/base/examples/responsive-combobox-demo"
import { assembleRegistryObject } from "../../scripts/build-registry.mjs"

interface FrameworkOption {
  readonly id: string
  readonly name: string
}

const FRAMEWORKS: readonly FrameworkOption[] = [
  { id: "next", name: "Next.js" },
  { id: "vite", name: "Vite" },
  { id: "astro", name: "Astro" },
  { id: "remix", name: "Remix" },
]

const FRAMEWORK_ITEMS = createComboboxItems(FRAMEWORKS, {
  getValue: (item) => item.id,
  getLabel: (item) => item.name,
})

describe("ResponsiveCombobox SSR", () => {
  it("renders Pattern A single-select cleanly on the server with committed value label", () => {
    const html = renderToString(
      <ResponsiveCombobox
        items={FRAMEWORK_ITEMS}
        defaultValue="vite"
        responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
      >
        <ResponsiveComboboxInput placeholder="Select framework..." showClear />
        <ResponsiveComboboxContent>
          <ResponsiveComboboxSearch placeholder="Search frameworks..." />
          <ResponsiveComboboxList>
            {(item: FrameworkOption) => (
              <ResponsiveComboboxItem key={item.id} value={item.id}>
                {item.name}
              </ResponsiveComboboxItem>
            )}
          </ResponsiveComboboxList>
          <ResponsiveComboboxEmpty>No framework found.</ResponsiveComboboxEmpty>
        </ResponsiveComboboxContent>
      </ResponsiveCombobox>,
    )

    expect(html).toContain("Vite")
  })

  it("renders Pattern A multi-select chips cleanly on the server", () => {
    const html = renderToString(
      <ResponsiveCombobox
        multiple
        items={FRAMEWORK_ITEMS}
        defaultValue={["next", "astro"]}
        responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
      >
        <ResponsiveComboboxChips>
          <ResponsiveComboboxValue>
            {(values: readonly string[]) => (
              <>
                {values.map((val) => (
                  <ResponsiveComboboxChip key={val}>
                    {val}
                  </ResponsiveComboboxChip>
                ))}
                <ResponsiveComboboxChipsInput placeholder="Add framework..." />
              </>
            )}
          </ResponsiveComboboxValue>
        </ResponsiveComboboxChips>
        <ResponsiveComboboxContent>
          <ResponsiveComboboxSearch placeholder="Search frameworks..." />
          <ResponsiveComboboxList>
            {(item: FrameworkOption) => (
              <ResponsiveComboboxItem key={item.id} value={item.id}>
                {item.name}
              </ResponsiveComboboxItem>
            )}
          </ResponsiveComboboxList>
          <ResponsiveComboboxFooter />
        </ResponsiveComboboxContent>
      </ResponsiveCombobox>,
    )

    expect(html).toContain("next")
    expect(html).toContain("astro")
    expect(html).toContain("Add framework...")
  })

  it("renders Pattern B button trigger + panel input cleanly on the server", () => {
    const html = renderToString(
      <ResponsiveCombobox
        items={FRAMEWORK_ITEMS}
        defaultValue="remix"
        responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
      >
        <ResponsiveComboboxTrigger>
          <ResponsiveComboboxValue placeholder="Choose framework" />
        </ResponsiveComboboxTrigger>
        <ResponsiveComboboxContent>
          <ResponsiveComboboxInput placeholder="Filter frameworks..." />
          <ResponsiveComboboxList>
            {(item: FrameworkOption) => (
              <ResponsiveComboboxItem key={item.id} value={item.id}>
                {item.name}
              </ResponsiveComboboxItem>
            )}
          </ResponsiveComboboxList>
          <ResponsiveComboboxEmpty>No results.</ResponsiveComboboxEmpty>
        </ResponsiveComboboxContent>
      </ResponsiveCombobox>,
    )

    expect(html).toContain("Remix")
  })

  it("renders ResponsiveComboboxDemo cleanly on the server", () => {
    const html = renderToString(<ResponsiveComboboxDemo />)
    expect(html).toContain("Next.js")
  })
})

describe("Ticket #47 registry manifest metadata & dependencies", () => {
  it("declares exact dependencies and meta for responsive-combobox and responsive-combobox-demo", () => {
    const registry = assembleRegistryObject()
    const byName = new Map(registry.items.map((item) => [item.name, item]))

    const comboboxItem = byName.get("responsive-combobox")
    const demoItem = byName.get("responsive-combobox-demo")

    expect(comboboxItem).toBeDefined()
    expect(demoItem).toBeDefined()

    expect(comboboxItem?.type).toBe("registry:ui")
    expect(comboboxItem?.meta).toEqual({ base: "base", tier: 2 })
    expect(comboboxItem?.dependencies).toEqual([
      "@base-ui/react",
      "cn",
      "lucide-react",
    ])
    expect(comboboxItem?.registryDependencies).toEqual([
      "drawer",
      "sheet",
      "input-group",
      "button",
      "Jbmanllr/shadcn-extended/responsive-overlay",
      "Jbmanllr/shadcn-extended/use-input-capability",
      "Jbmanllr/shadcn-extended/selection-commit",
      "Jbmanllr/shadcn-extended/responsive-picker-frame",
    ])

    expect(demoItem?.type).toBe("registry:component")
    expect(demoItem?.meta).toEqual({ base: "base", tier: 2 })
  })
})
