"use client"

import { useMemo, useState } from "react"
import { Field } from "@base-ui/react/field"

import { Button } from "@/components/ui/button"
import {
  ResponsiveCombobox,
  ResponsiveComboboxApply,
  ResponsiveComboboxCancel,
  ResponsiveComboboxChip,
  ResponsiveComboboxChips,
  ResponsiveComboboxChipsInput,
  ResponsiveComboboxClear,
  ResponsiveComboboxContent,
  ResponsiveComboboxDescription,
  ResponsiveComboboxEmpty,
  ResponsiveComboboxFooter,
  ResponsiveComboboxHeader,
  ResponsiveComboboxInput,
  ResponsiveComboboxItem,
  ResponsiveComboboxList,
  ResponsiveComboboxReset,
  ResponsiveComboboxSearch,
  ResponsiveComboboxStatus,
  ResponsiveComboboxTitle,
  ResponsiveComboboxTrigger,
  ResponsiveComboboxValue,
  createComboboxItems,
  useComboboxAnchor,
} from "@/components/ui/responsive-combobox"

interface FrameworkOption {
  readonly id: string
  readonly name: string
  readonly category: string
}

const FRAMEWORKS: readonly FrameworkOption[] = [
  { id: "next", name: "Next.js", category: "Full-stack" },
  { id: "vite", name: "Vite", category: "Build tool" },
  { id: "astro", name: "Astro", category: "Content" },
  { id: "remix", name: "Remix", category: "Full-stack" },
  { id: "tanstack-start", name: "TanStack Start", category: "Full-stack" },
  { id: "sveltekit", name: "SvelteKit", category: "Full-stack" },
]

const FRAMEWORK_ITEMS = createComboboxItems(FRAMEWORKS, {
  getValue: (item) => item.id,
  getLabel: (item) => item.name,
})

const FRAMEWORK_LABEL_BY_ID = new Map<string, string>(
  FRAMEWORKS.map((item) => [item.id, item.name]),
)

const ASYNC_CATALOG: readonly FrameworkOption[] = [
  { id: "us-east", name: "US East (Virginia)", category: "Americas" },
  { id: "us-west", name: "US West (Oregon)", category: "Americas" },
  { id: "eu-central", name: "EU Central (Frankfurt)", category: "Europe" },
  { id: "eu-west", name: "EU West (Dublin)", category: "Europe" },
  { id: "ap-northeast", name: "AP Northeast (Tokyo)", category: "Asia" },
]

/**
 * Runnable demo showcasing `ResponsiveCombobox` across `"drawer"` (base),
 * `"sheet"` (sm), and `"combobox"` (lg):
 * - Pattern A single-select with `showClear`
 * - Pattern A multi-select with `Chips` + in-Content summary rail + Staged Draft footer
 * - Pattern B button trigger + panel input with async (`filter={null}` + `aria-busy` + `Status`)
 */
export function ResponsiveComboboxDemo() {
  const [singleFramework, setSingleFramework] = useState<string | null>("next")
  const [selectedFrameworks, setSelectedFrameworks] = useState<string[]>([
    "next",
    "vite",
  ])
  const [region, setRegion] = useState<string | null>("eu-central")
  const [regionQuery, setRegionQuery] = useState("")
  const chipsAnchor = useComboboxAnchor()

  const { filteredRegions, regionItems } = useMemo(() => {
    const normalizedQuery = regionQuery.trim().toLowerCase()
    const nextFiltered =
      normalizedQuery.length === 0
        ? ASYNC_CATALOG
        : ASYNC_CATALOG.filter((entry) =>
            entry.name.toLowerCase().includes(normalizedQuery),
          )
    const nextItems = createComboboxItems(nextFiltered, {
      getValue: (item) => item.id,
      getLabel: (item) => item.name,
    })
    return { filteredRegions: nextFiltered, regionItems: nextItems }
  }, [regionQuery])

  return (
    <div className="flex w-full max-w-md flex-col gap-5">
      <Field.Root className="flex flex-col gap-1.5">
        <Field.Label className="text-sm font-medium text-foreground">
          Primary framework (Pattern A · single)
        </Field.Label>
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          value={singleFramework}
          onValueChange={setSingleFramework}
          responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
        >
          <ResponsiveComboboxInput
            placeholder="Select a framework..."
            showClear
          />
          <ResponsiveComboboxContent>
            <ResponsiveComboboxHeader>
              <ResponsiveComboboxTitle>
                Select framework
              </ResponsiveComboboxTitle>
              <ResponsiveComboboxDescription>
                Choose your primary frontend framework.
              </ResponsiveComboboxDescription>
            </ResponsiveComboboxHeader>
            <ResponsiveComboboxSearch placeholder="Search frameworks..." />
            <ResponsiveComboboxList>
              {(item: FrameworkOption) => (
                <ResponsiveComboboxItem key={item.id} value={item.id}>
                  {item.name}
                </ResponsiveComboboxItem>
              )}
            </ResponsiveComboboxList>
            <ResponsiveComboboxEmpty>
              No framework found.
            </ResponsiveComboboxEmpty>
          </ResponsiveComboboxContent>
        </ResponsiveCombobox>
      </Field.Root>

      <Field.Root className="flex flex-col gap-1.5">
        <Field.Label className="text-sm font-medium text-foreground">
          Supported runtimes (Pattern A · multi-select staged)
        </Field.Label>
        <ResponsiveCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          value={selectedFrameworks}
          onValueChange={setSelectedFrameworks}
          responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
        >
          <ResponsiveComboboxChips ref={chipsAnchor}>
            <ResponsiveComboboxValue>
              {(values: readonly string[]) => (
                <>
                  {values.map((val) => (
                    <ResponsiveComboboxChip key={val}>
                      {FRAMEWORK_LABEL_BY_ID.get(val) ?? val}
                    </ResponsiveComboboxChip>
                  ))}
                  <ResponsiveComboboxChipsInput placeholder="Add runtimes..." />
                </>
              )}
            </ResponsiveComboboxValue>
          </ResponsiveComboboxChips>
          <ResponsiveComboboxContent anchor={chipsAnchor}>
            <ResponsiveComboboxHeader>
              <ResponsiveComboboxTitle>Select runtimes</ResponsiveComboboxTitle>
              <ResponsiveComboboxDescription>
                Changes stage on mobile until you tap Apply.
              </ResponsiveComboboxDescription>
            </ResponsiveComboboxHeader>
            <ResponsiveComboboxSearch placeholder="Filter runtimes..." />
            <ResponsiveComboboxChips>
              <ResponsiveComboboxValue>
                {(values: readonly string[]) =>
                  values.map((val) => (
                    <ResponsiveComboboxChip key={val}>
                      {FRAMEWORK_LABEL_BY_ID.get(val) ?? val}
                    </ResponsiveComboboxChip>
                  ))
                }
              </ResponsiveComboboxValue>
            </ResponsiveComboboxChips>
            <ResponsiveComboboxList>
              {(item: FrameworkOption) => (
                <ResponsiveComboboxItem key={item.id} value={item.id}>
                  {item.name}
                </ResponsiveComboboxItem>
              )}
            </ResponsiveComboboxList>
            <ResponsiveComboboxEmpty>No runtime found.</ResponsiveComboboxEmpty>
            <ResponsiveComboboxFooter>
              <ResponsiveComboboxClear />
              <ResponsiveComboboxReset />
              <ResponsiveComboboxCancel />
              <ResponsiveComboboxApply />
            </ResponsiveComboboxFooter>
          </ResponsiveComboboxContent>
        </ResponsiveCombobox>
      </Field.Root>

      <Field.Root className="flex flex-col gap-1.5">
        <Field.Label className="text-sm font-medium text-foreground">
          Deployment region (Pattern B · async ergonomics)
        </Field.Label>
        <ResponsiveCombobox
          items={regionItems}
          filter={null}
          value={region}
          onValueChange={setRegion}
          inputValue={regionQuery}
          onInputValueChange={(next) => setRegionQuery(next)}
          responsive={{ base: "drawer", sm: "sheet", lg: "combobox" }}
        >
          <ResponsiveComboboxTrigger
            render={<Button variant="outline" className="w-full" />}
          >
            <ResponsiveComboboxValue placeholder="Choose region..." />
          </ResponsiveComboboxTrigger>
          <ResponsiveComboboxContent>
            <ResponsiveComboboxHeader>
              <ResponsiveComboboxTitle>
                Deployment region
              </ResponsiveComboboxTitle>
            </ResponsiveComboboxHeader>
            <ResponsiveComboboxInput placeholder="Filter regions..." />
            <ResponsiveComboboxStatus>
              {filteredRegions.length} region
              {filteredRegions.length === 1 ? "" : "s"} available
            </ResponsiveComboboxStatus>
            <ResponsiveComboboxList aria-busy={false}>
              {(item: FrameworkOption) => (
                <ResponsiveComboboxItem key={item.id} value={item.id}>
                  {item.name}
                </ResponsiveComboboxItem>
              )}
            </ResponsiveComboboxList>
            <ResponsiveComboboxEmpty>
              No matching region.
            </ResponsiveComboboxEmpty>
          </ResponsiveComboboxContent>
        </ResponsiveCombobox>
      </Field.Root>
    </div>
  )
}
