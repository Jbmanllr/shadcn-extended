"use client"

import { useId, useMemo, useState } from "react"
import { Field as BaseField } from "@base-ui/react/field"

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
  useComboboxFilter,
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

const REGION_CATALOG: readonly FrameworkOption[] = [
  { id: "us-east-1", name: "US East (Virginia)", category: "Americas" },
  { id: "us-east-2", name: "US East (Ohio)", category: "Americas" },
  { id: "us-west-1", name: "US West (California)", category: "Americas" },
  { id: "us-west-2", name: "US West (Oregon)", category: "Americas" },
  { id: "ca-central-1", name: "Canada (Montreal)", category: "Americas" },
  { id: "sa-east-1", name: "South America (São Paulo)", category: "Americas" },
  { id: "eu-central-1", name: "EU Central (Frankfurt)", category: "Europe" },
  { id: "eu-west-1", name: "EU West (Dublin)", category: "Europe" },
  { id: "eu-west-2", name: "EU West (London)", category: "Europe" },
  { id: "eu-west-3", name: "EU West (Paris)", category: "Europe" },
  { id: "eu-north-1", name: "EU North (Stockholm)", category: "Europe" },
  { id: "ap-northeast-1", name: "AP Northeast (Tokyo)", category: "Asia" },
  { id: "ap-northeast-2", name: "AP Northeast (Seoul)", category: "Asia" },
  { id: "ap-southeast-1", name: "AP Southeast (Singapore)", category: "Asia" },
  { id: "ap-southeast-2", name: "AP Southeast (Sydney)", category: "Asia" },
  { id: "ap-south-1", name: "AP South (Mumbai)", category: "Asia" },
]

const REGION_ITEMS = createComboboxItems(REGION_CATALOG, {
  getValue: (item) => item.id,
  getLabel: (item) => item.name,
})

const DEFAULT_SELECTED_FRAMEWORKS = ["next", "vite"] as const

const TRIGGER_BUTTON_ELEMENT = <Button variant="outline" className="w-full" />

export function ResponsiveComboboxDemo() {
  const [selectedFrameworks, setSelectedFrameworks] = useState<string[]>([
    ...DEFAULT_SELECTED_FRAMEWORKS,
  ])
  const [region, setRegion] = useState<string | null>("eu-central-1")
  const [regionQuery, setRegionQuery] = useState("")
  const [submittedSummary, setSubmittedSummary] = useState<string | null>(null)
  const chipsAnchor = useComboboxAnchor()
  const comboboxFilter = useComboboxFilter()
  const id = useId()

  const filteredRegions = useMemo(() => {
    const normalizedQuery = regionQuery.trim()
    if (normalizedQuery.length === 0) {
      return REGION_CATALOG
    }
    return REGION_CATALOG.filter(
      (entry) =>
        comboboxFilter.contains(entry.name, normalizedQuery) ||
        comboboxFilter.contains(entry.category, normalizedQuery),
    )
  }, [comboboxFilter, regionQuery])

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        const formData = new FormData(event.currentTarget)
        const primary = String(formData.get("primary_framework") ?? "")
        const primaryLabel =
          primary.length > 0 ? FRAMEWORK_ITEMS.getLabel(primary) : "None"
        const runtimesLabel =
          selectedFrameworks.length > 0
            ? selectedFrameworks
                .map((val) => FRAMEWORK_ITEMS.getLabel(val))
                .join(", ")
            : "None"
        const regionLabel =
          region !== null ? REGION_ITEMS.getLabel(region) : "None"
        setSubmittedSummary(
          `Primary: ${primaryLabel} · Runtimes: ${runtimesLabel} · Region: ${regionLabel}`,
        )
      }}
      onReset={() => {
        setSelectedFrameworks([...DEFAULT_SELECTED_FRAMEWORKS])
        setRegion("eu-central-1")
        setRegionQuery("")
        setSubmittedSummary(null)
      }}
      className="flex w-full max-w-md flex-col gap-5"
    >
      <FieldGroup>
        <BaseField.Root
          name="primary_framework"
          className="flex flex-col gap-2"
        >
          <BaseField.Label className="text-sm leading-snug font-medium">
            Primary framework (custom filter &amp; Field.Root)
          </BaseField.Label>
          <ResponsiveCombobox<string, false, FrameworkOption>
            items={FRAMEWORK_ITEMS}
            defaultValue="next"
            required
            filter={(item, query) =>
              comboboxFilter.contains(item.name, query) ||
              comboboxFilter.contains(item.category, query)
            }
            responsive={THREE_WAY_RESPONSIVE}
          >
            <ResponsiveComboboxInput
              placeholder="Search by name or category…"
              showClear
            />
            <ResponsiveComboboxContent>
              <ResponsiveComboboxHeader>
                <ResponsiveComboboxTitle>
                  Select framework
                </ResponsiveComboboxTitle>
                <ResponsiveComboboxDescription>
                  Matches framework name or category (for example, Build tool).
                </ResponsiveComboboxDescription>
              </ResponsiveComboboxHeader>
              <ResponsiveComboboxSearch placeholder="Search frameworks…" />
              <ResponsiveComboboxList>
                {(item: FrameworkOption) => (
                  <ResponsiveComboboxItem key={item.id} value={item.id}>
                    <span>{item.name}</span>
                    <span className="ms-auto text-xs text-muted-foreground">
                      {item.category}
                    </span>
                  </ResponsiveComboboxItem>
                )}
              </ResponsiveComboboxList>
              <ResponsiveComboboxEmpty>
                No framework found.
              </ResponsiveComboboxEmpty>
            </ResponsiveComboboxContent>
          </ResponsiveCombobox>
        </BaseField.Root>

        <Field>
          <FieldLabel htmlFor={`${id}-supported-runtimes`}>
            Supported runtimes (multi-select with Staged Draft &amp; Reset)
          </FieldLabel>
          <ResponsiveCombobox
            multiple
            name="supported_runtimes"
            items={FRAMEWORK_ITEMS}
            value={selectedFrameworks}
            resetValue={DEFAULT_SELECTED_FRAMEWORKS}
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
                      placeholder="Add runtimes…"
                    />
                  </>
                )}
              </ResponsiveComboboxValue>
            </ResponsiveComboboxChips>
            <ResponsiveComboboxContent anchor={chipsAnchor}>
              <ResponsiveComboboxHeader>
                <ResponsiveComboboxTitle>
                  Select runtimes
                </ResponsiveComboboxTitle>
                <ResponsiveComboboxDescription>
                  Changes stage on mobile until you tap Apply.
                </ResponsiveComboboxDescription>
              </ResponsiveComboboxHeader>
              <ResponsiveComboboxSearch placeholder="Filter runtimes…" />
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
              <ResponsiveComboboxEmpty>
                No runtime found.
              </ResponsiveComboboxEmpty>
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
            Deployment region (trigger, filteredItems &amp; virtualized)
          </FieldLabel>
          <ResponsiveCombobox
            items={REGION_ITEMS}
            filteredItems={filteredRegions}
            virtualized
            value={region}
            onValueChange={setRegion}
            inputValue={regionQuery}
            onInputValueChange={(next) => setRegionQuery(next)}
            responsive={THREE_WAY_RESPONSIVE}
          >
            <ResponsiveComboboxTrigger
              id={`${id}-deployment-region`}
              render={TRIGGER_BUTTON_ELEMENT}
            >
              <ResponsiveComboboxValue placeholder="Choose region…" />
            </ResponsiveComboboxTrigger>
            <ResponsiveComboboxContent>
              <ResponsiveComboboxHeader>
                <ResponsiveComboboxTitle>
                  Deployment region
                </ResponsiveComboboxTitle>
              </ResponsiveComboboxHeader>
              <ResponsiveComboboxInput placeholder="Filter regions…" />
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

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor={`${id}-readonly-framework`}>
              Production lock (read-only)
            </FieldLabel>
            <ResponsiveCombobox
              items={FRAMEWORK_ITEMS}
              defaultValue="next"
              readOnly
              responsive={THREE_WAY_RESPONSIVE}
            >
              <ResponsiveComboboxInput
                id={`${id}-readonly-framework`}
                placeholder="Locked framework…"
              />
              <ResponsiveComboboxContent>
                <ResponsiveComboboxSearch placeholder="Search…" />
                <ResponsiveComboboxList>
                  {(item: FrameworkOption) => (
                    <ResponsiveComboboxItem key={item.id} value={item.id}>
                      {item.name}
                    </ResponsiveComboboxItem>
                  )}
                </ResponsiveComboboxList>
              </ResponsiveComboboxContent>
            </ResponsiveCombobox>
          </Field>

          <Field>
            <FieldLabel htmlFor={`${id}-disabled-framework`}>
              Legacy target (disabled)
            </FieldLabel>
            <ResponsiveCombobox
              items={FRAMEWORK_ITEMS}
              defaultValue="remix"
              disabled
              responsive={THREE_WAY_RESPONSIVE}
            >
              <ResponsiveComboboxInput
                id={`${id}-disabled-framework`}
                placeholder="Disabled framework…"
              />
              <ResponsiveComboboxContent>
                <ResponsiveComboboxSearch placeholder="Search…" />
                <ResponsiveComboboxList>
                  {(item: FrameworkOption) => (
                    <ResponsiveComboboxItem key={item.id} value={item.id}>
                      {item.name}
                    </ResponsiveComboboxItem>
                  )}
                </ResponsiveComboboxList>
              </ResponsiveComboboxContent>
            </ResponsiveCombobox>
          </Field>
        </div>
      </FieldGroup>

      <div className="flex items-center gap-2">
        <Button type="submit">Save stack</Button>
        <Button type="reset" variant="outline">
          Reset form
        </Button>
      </div>

      {submittedSummary !== null ? (
        <p className="text-xs text-muted-foreground" role="status">
          {submittedSummary}
        </p>
      ) : null}
    </form>
  )
}
