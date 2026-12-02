"use client"

import { useId, useMemo, useState } from "react"

import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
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

const THREE_WAY_RESPONSIVE = {
  base: "drawer",
  sm: "sheet",
  lg: "combobox",
} as const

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
  const id = useId()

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
    <FieldGroup className="w-full max-w-md">
      <Field>
        <FieldLabel htmlFor={`${id}-primary-framework`}>
          Primary framework (Pattern A · single)
        </FieldLabel>
        <ResponsiveCombobox
          items={FRAMEWORK_ITEMS}
          value={singleFramework}
          onValueChange={setSingleFramework}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveComboboxInput
            id={`${id}-primary-framework`}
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
      </Field>

      <Field>
        <FieldLabel htmlFor={`${id}-supported-runtimes`}>
          Supported runtimes (Pattern A · multi-select staged)
        </FieldLabel>
        <ResponsiveCombobox
          multiple
          items={FRAMEWORK_ITEMS}
          value={selectedFrameworks}
          onValueChange={setSelectedFrameworks}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveComboboxChips ref={chipsAnchor}>
            <ResponsiveComboboxValue>
              {(values: readonly string[]) => (
                <>
                  {values.map((val) => (
                    <ResponsiveComboboxChip key={val}>
                      {FRAMEWORK_ITEMS.getLabel(val)}
                    </ResponsiveComboboxChip>
                  ))}
                  <ResponsiveComboboxChipsInput
                    id={`${id}-supported-runtimes`}
                    placeholder="Add runtimes..."
                  />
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
                      {FRAMEWORK_ITEMS.getLabel(val)}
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
      </Field>

      <Field>
        <FieldLabel htmlFor={`${id}-deployment-region`}>
          Deployment region (Pattern B · async ergonomics)
        </FieldLabel>
        <ResponsiveCombobox
          items={regionItems}
          filter={null}
          value={region}
          onValueChange={setRegion}
          inputValue={regionQuery}
          onInputValueChange={(next) => setRegionQuery(next)}
          responsive={THREE_WAY_RESPONSIVE}
        >
          <ResponsiveComboboxTrigger
            id={`${id}-deployment-region`}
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
      </Field>
    </FieldGroup>
  )
}
