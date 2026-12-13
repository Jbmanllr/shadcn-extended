import {
  createFacetItems,
  type FacetOption,
} from "@/components/ui/shadcn-extended/faceted-filter"

export const STATUS_ITEMS = createFacetItems<FacetOption<string>>([
  { value: "backlog", label: "Backlog", count: 0 },
  { value: "todo", label: "Todo", count: 8 },
  { value: "in-progress", label: "In Progress", count: 5 },
  { value: "done", label: "Done", count: 21 },
  {
    value: "cafe-review",
    label: "Café Review",
    count: 2,
    keywords: ["coffee", "triage"],
  },
])

export function buildFlatOptions(
  count: number,
  offset = 0,
): readonly FacetOption<string>[] {
  return Array.from({ length: count }, (_, idx) => {
    const n = offset + idx
    return {
      value: `opt-${n}`,
      label: `Option ${String(n).padStart(4, "0")}`,
      count: n % 10,
    }
  })
}
